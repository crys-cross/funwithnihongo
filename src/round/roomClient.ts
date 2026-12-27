import type { BaseSettings, GameId, Rules } from '../../shared/games/types.ts';
import { type ClientMessage, type EndReason, type RoomState, type SeatNumber, type ServerMessage } from '../../shared/protocol.ts';
import { type Action, advance, type Progress } from '../../shared/round.ts';
import { canSleep, roomAddress } from './raceServer.ts';

export type RoomView = {
  status: 'connecting' | 'open' | 'retrying';
  ended: EndReason | 'unreachable' | null;
  room: RoomState | null;
  seat: SeatNumber | null;
  /** Add to this device's clock to get the server's. */
  offset: number;
  /** This player's place, including answers the server hasn't confirmed yet. */
  mine: Progress | null;
  /** Goes up each time the room is read afresh after connecting. Changes that come with it already happened. */
  sync: number;
};

type Goal = { t: 'create'; settings: BaseSettings } | { t: 'join'; code: string };
type Kept = { code: string; token: string };
/** The game this device has loaded, and how its answers are judged. */
type Racing = { id: GameId; rules: Pick<Rules, 'isCorrect'> };

const KEY = 'yomise-seat';
const RETRY_MS = [0, 500, 1000, 2000, 3000];
const GIVE_UP_MS = 60_000;
/** For the first connection, when the server may have to wake up. */
const WAKE_MS = 180_000;
const CONNECT_MS = 25_000;
/** With no reply to a ping for this long, the connection is dead, whatever the browser says. */
const SILENT_MS = 8000;
/** Actions sent in one second. The server hangs up at 20 messages, and there may be a pile to catch up on. */
const BURST = 8;

const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

const read = (storage: () => Storage): Kept | null => {
  try {
    const kept = JSON.parse(storage().getItem(KEY) ?? 'null') as Kept | null;
    return kept && typeof kept.code === 'string' && typeof kept.token === 'string' ? kept : null;
  } catch { return null; }
};
const write = (storage: () => Storage, kept: Kept | null) => {
  try {
    if (kept) storage().setItem(KEY, JSON.stringify(kept));
    else storage().removeItem(KEY);
  } catch { /* Private mode: rejoining after closing the tab won't work, but playing will. */ }
};
// This tab's own seat, and a copy that outlives the tab.
const tab = () => sessionStorage;
const device = () => localStorage;

/** Leaves a room after the connection has dropped, so the other player isn't left waiting. */
function sayGoodbye({ code, token }: Kept, tries = 10) {
  const socket = new WebSocket(roomAddress());
  let told = false;
  socket.onopen = () => {
    for (const message of [{ t: 'resume', code, token, takeover: true }, { t: 'leave' }] satisfies ClientMessage[]) socket.send(JSON.stringify(message));
    told = true;
  };
  socket.onclose = () => { if (!told && tries > 1) setTimeout(() => sayGoodbye({ code, token }, tries - 1), 3000); };
}

/** One player's link to a coop room. It reconnects by itself and shows answers before the server confirms them. */
export class RoomClient {
  view: RoomView = { status: 'connecting', ended: null, room: null, seat: null, offset: 0, mine: null, sync: 0 };
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private goal: Goal;
  /** The game asked for: the one player 1 picked, or the one in the link. */
  private asked: GameId;
  /** What this device has loaded. It may be behind the room for a moment. */
  private game: Racing | null = null;
  private seatKey: Kept | null = null;
  /** The seat key we're trying, if it came from an earlier tab. */
  private borrowed = false;
  /** An earlier tab's key that was refused because the server still thought that tab was open. */
  private spare: Kept | null = null;
  private pending: Action[] = [];
  private bestTrip = Infinity;
  private attempt = 0;
  private lostAt: number | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private pinger: ReturnType<typeof setInterval> | undefined;
  private closed = false;
  /** The room has arrived over this connection, so the server is ready for answers. */
  private live = false;
  /** The pending actions already sent over this connection, and how many more may go this second. */
  private sent = new Set<Action>();
  private quota = BURST;
  private silence: ReturnType<typeof setTimeout> | undefined;
  /** Joining again with the same token finds the same seat, even if the server's first reply got lost. */
  private ticket = newToken();

  constructor(goal: Goal, game: GameId) {
    this.goal = goal;
    this.asked = game;
    if (goal.t === 'join') {
      const own = read(tab);
      const earlier = read(device);
      // The code is enough: the race may have moved to another game since the link was made.
      if (own?.code === goal.code) this.seatKey = own;
      else if (earlier?.code === goal.code) { this.seatKey = earlier; this.borrowed = true; }
    }
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.view;

  open = () => {
    this.closed = false;
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  };

  /** Drops the connection but keeps the seat. */
  close = () => {
    this.closed = true;
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    clearInterval(this.pinger);
    clearTimeout(this.silence);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.live = false;
    this.socket?.close();
    this.socket = null;
  };

  /** Gives up the seat, which closes the room for both players. */
  leave = () => {
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ t: 'leave' });
    else if (this.seatKey && !this.view.ended) sayGoodbye(this.seatKey);
    this.forget();
    this.close();
  };

  /** Player 1 asks for a new round, maybe of another game. Nothing changes here until the server agrees. */
  restart = (game: GameId, settings: BaseSettings) => {
    if (this.live) this.send({ t: 'restart', round: this.view.room!.round, game, settings });
  };

  /** This device has loaded a game, so its rounds can start. */
  useGame = (game: Racing) => {
    this.game = game;
    this.sayReady();
  };

  /** Answers the lobby's question. Anything the server sends asks it again, so a lost reply doesn't matter. */
  private sayReady() {
    const { room, seat } = this.view;
    if (!this.live || !room || seat === null || room.phase !== 'lobby' || room.game !== this.game?.id || room.seats[seat]?.ready) return;
    this.send({ t: 'ready', round: room.round, game: room.game });
  }

  act = (action: Action) => {
    const { room, mine } = this.view;
    if (!room || !mine || !this.game || room.phase !== 'playing' || room.game !== this.game.id) return;
    if (advance(mine, room.deck, action, this.game.rules) === mine) return;
    this.pending.push(action);
    this.flush();
    this.update({});
  };

  /** Sends what the server hasn't heard yet, in order and not too fast. */
  private flush() {
    if (!this.live) return;
    for (const action of this.pending) {
      if (this.sent.has(action)) continue;
      if (this.quota === 0) return;
      if (this.quota-- === BURST) this.later(() => { this.quota = BURST; this.flush(); }, 1000);
      this.sent.add(action);
      this.deliver(action);
    }
  }

  /** Drops this player's saved seat, but never one from another race. */
  private forget() {
    for (const storage of [tab, device]) if (read(storage)?.token === this.seatKey?.token) write(storage, null);
  }

  private deliver(action: Action) {
    const { round } = this.view.room!;
    this.send(action.kind === 'answer'
      ? { t: 'answer', round, index: action.index, text: action.text }
      : { t: 'help', round, index: action.index });
  }

  private send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private later(run: () => void, ms: number) {
    const timer = setTimeout(() => { this.timers.delete(timer); run(); }, ms);
    this.timers.add(timer);
    return timer;
  }

  private connect() {
    if (this.closed || this.socket) return;
    const socket = new WebSocket(roomAddress());
    this.socket = socket;
    this.live = false;
    this.sent.clear();
    const slow = this.later(() => socket.close(), CONNECT_MS);
    socket.onopen = () => {
      clearTimeout(slow);
      this.hello();
      this.bestTrip = Infinity;
      this.ping();
      clearInterval(this.pinger);
      let pings = 0;
      // A few quick pings settle the clock, then one now and then keeps it true.
      this.pinger = setInterval(() => { if (++pings < 5 || pings % 20 === 0) this.ping(); }, 500);
    };
    socket.onmessage = (event) => { if (this.socket === socket) this.hear(JSON.parse(String(event.data)) as ServerMessage); };
    socket.onclose = () => {
      clearTimeout(slow);
      this.lose(socket);
    };
  }

  private lose(socket: WebSocket) {
    if (this.socket !== socket) return;
    this.socket = null;
    this.live = false;
    clearInterval(this.pinger);
    clearTimeout(this.silence);
    this.silence = undefined;
    this.retry();
  }

  private hello() {
    const game = this.asked;
    if (this.seatKey) this.send({ t: 'resume', ...this.seatKey, takeover: !this.borrowed });
    else this.send(this.goal.t === 'join' ? { ...this.goal, game, token: this.ticket } : { ...this.goal, game });
  }

  private retry() {
    if (this.closed || this.view.ended) return;
    this.lostAt ??= Date.now();
    const patience = !this.view.room && canSleep() ? WAKE_MS : GIVE_UP_MS;
    if (Date.now() - this.lostAt > patience) return this.update({ ended: 'unreachable' });
    this.update({ status: this.view.room ? 'retrying' : 'connecting' });
    this.later(() => this.connect(), RETRY_MS[Math.min(this.attempt++, RETRY_MS.length - 1)]!);
  }

  /** Phones cut connections in the background. Come straight back when the page does. */
  private wake = () => {
    if (document.hidden || this.closed || this.view.ended) return;
    this.lostAt = null;
    this.attempt = 0;
    if (this.socket?.readyState === WebSocket.OPEN) this.ping();
    else this.connect();
  };

  private ping() {
    const { socket } = this;
    if (!socket) return;
    this.send({ t: 'ping', at: Date.now() });
    // After a phone changes networks, a dead connection can look open for minutes.
    this.silence ??= setTimeout(() => { this.lose(socket); socket.close(); }, SILENT_MS);
  }

  private hear(message: ServerMessage) {
    clearTimeout(this.silence);
    this.silence = undefined;
    switch (message.t) {
      case 'welcome':
        this.attempt = 0;
        this.lostAt = null;
        this.borrowed = false;
        this.spare = null;
        this.seatKey = { code: message.code, token: message.token };
        write(tab, this.seatKey);
        write(device, this.seatKey);
        this.update({ status: 'open', seat: message.seat });
        break;
      case 'room': {
        const { room } = message;
        const changed = room.round !== this.view.room?.round;
        if (changed || room.phase !== 'playing') this.pending = [];
        const sync = this.view.sync + (this.live ? 0 : 1);
        this.live = true;
        this.update({ room, sync });
        // Send again whatever the server missed, or answered with this.
        this.sent.clear();
        this.flush();
        this.sayReady();
        break;
      }
      case 'progress': {
        const { room } = this.view;
        if (!room || message.round !== room.round) break;
        const seats: RoomState['seats'] = [...room.seats];
        const seat = seats[message.seat];
        if (seat) seats[message.seat] = { ...seat, progress: message.progress };
        this.update({ room: { ...room, seats } });
        break;
      }
      case 'taken':
        // Someone is using that seat. If the key came from an earlier tab, join as a new player.
        if (this.borrowed && this.goal.t === 'join') { this.spare = this.seatKey; this.seatKey = null; this.borrowed = false; this.hello(); }
        else this.finish('gone');
        break;
      case 'end':
        // Both seats taken, but one may be ours from a tab that has just closed. Keep asking
        // for it: the server notices a vanished tab within a minute.
        if (message.reason === 'full' && this.spare) { this.seatKey = this.spare; this.borrowed = true; this.attempt = RETRY_MS.length; }
        else this.finish(message.reason);
        break;
      case 'pong': {
        const trip = Date.now() - message.at;
        // The quickest reply gives the best guess at the server's clock.
        const offset = Math.round(message.now + trip / 2 - Date.now());
        // If a reply disagrees by more than its own travel time, this device's clock was changed.
        const moved = Math.abs(offset - this.view.offset) > trip + this.bestTrip;
        if (trip >= 0 && (trip < this.bestTrip || moved)) {
          this.bestTrip = trip;
          this.update({ offset });
        }
      }
    }
  }

  private finish(ended: EndReason) {
    if (ended !== 'moved') this.forget();
    this.update({ ended });
    this.close();
  }

  private update(change: Partial<RoomView>) {
    const next = { ...this.view, ...change };
    const confirmed = next.room && next.seat !== null ? next.room.seats[next.seat]?.progress ?? null : null;
    if (confirmed && next.room) {
      const { deck } = next.room;
      this.pending = this.pending.filter((a) => a.index > confirmed.index || (a.index === confirmed.index && !(a.kind === 'help' && confirmed.helped)));
      const rules = this.game?.rules;
      next.mine = rules ? this.pending.reduce((progress, action) => advance(progress, deck, action, rules), confirmed) : confirmed;
    }
    this.view = next;
    this.listeners.forEach((listener) => listener());
  }
}
