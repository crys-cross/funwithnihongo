import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { BaseSettings, GameId, Rules } from '../../shared/games/types.ts';
import { type ClientMessage, CODE_PATTERN, type EndReason, GRACE_MS, type RoomState, type SeatNumber, type ServerMessage } from '../../shared/protocol.ts';
import { type Action, advance, COUNTDOWN_MS, type Progress, start } from '../../shared/round.ts';
import { rulesOf } from './games.ts';

/** One player's connection. The room decides when it closes. */
export type Connection = { send: (message: ServerMessage) => void; close: () => void };

type Seat = { token: string; connection: Connection | null; ready: boolean; progress: Progress; awayTimer?: NodeJS.Timeout };
type Room = {
  code: string;
  game: GameId;
  rules: Rules;
  settings: BaseSettings;
  round: number;
  phase: RoomState['phase'];
  deck: string[];
  startAt: number;
  endAt: number | null;
  finishedAt: number | null;
  seats: [Seat, Seat | null];
  roundTimer?: NodeJS.Timeout;
  /** When roundTimer goes off. */
  closesAt: number;
  idleTimer?: NodeJS.Timeout;
};

const MINUTE = 60_000;
// An open socket keeps the server running, and that costs credits, so quiet rooms close.
export const IDLE_MS = { lobby: 10 * MINUTE, playing: 10 * MINUTE, results: 5 * MINUTE };
/** How long a round without a time limit waits for a player who dropped. */
export const AWAY_MS = MINUTE;
export const MAX_ROOMS = 90;
/** Clients estimate the server's clock, so an answer can seem to arrive just before the start. */
const EARLY_MS = 500;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const newCode = () => Array.from({ length: 8 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
const TOKEN = /^[0-9a-f]{32}$/;
const newSeat = (connection: Connection, token?: unknown): Seat =>
  ({ token: typeof token === 'string' && TOKEN.test(token) ? token : randomBytes(16).toString('hex'), connection, ready: false, progress: start });
// Checked for shape first: comparing buffers of different sizes throws.
const sameToken = (stored: string, given: string) => TOKEN.test(given) && timingSafeEqual(Buffer.from(stored), Buffer.from(given));
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

/**
 * Coop rooms, held in memory. Node runs each message to the end before the next,
 * so two players can't change a room at the same moment.
 */
export class Rooms {
  private rooms = new Map<string, Room>();
  private places = new Map<Connection, { room: Room; seat: SeatNumber }>();

  get size() { return this.rooms.size; }
  has(connection: Connection) { return this.places.has(connection); }

  receive(connection: Connection, raw: unknown) {
    if (typeof raw !== 'object' || raw === null) return;
    const message = raw as ClientMessage;
    const place = this.places.get(connection);

    if (message.t === 'ping') {
      if (Number.isFinite(message.at)) connection.send({ t: 'pong', at: message.at, now: Date.now() });
      return;
    }
    if (!place) {
      if (message.t === 'create') this.create(connection, message);
      else if (message.t === 'join') this.join(connection, message);
      else if (message.t === 'resume') this.resume(connection, message);
      return;
    }
    const { room, seat } = place;
    if (message.t === 'answer' || message.t === 'help') this.act(room, seat, message);
    else if (message.t === 'restart' && seat === 0) this.restart(room, message);
    else if (message.t === 'ready') this.ready(room, seat, message);
    else if (message.t === 'leave') {
      this.places.delete(connection);
      room.seats[seat]!.connection = null;
      connection.close();
      this.end(room, 'left');
    }
  }

  disconnect(connection: Connection) {
    const place = this.places.get(connection);
    if (!place) return;
    this.places.delete(connection);
    const seat = place.room.seats[place.seat]!;
    seat.connection = null;
    seat.ready = false;
    seat.awayTimer = setTimeout(() => {
      // A timed round ends by itself. Only one without a limit would wait forever.
      if (place.room.phase === 'playing' && place.room.endAt === null) this.finish(place.room);
    }, AWAY_MS);
    this.share(place.room);
  }

  private create(connection: Connection, { game, settings: input }: { game: GameId; settings: unknown }) {
    const rules = rulesOf(game);
    const settings = rules?.readSettings(input);
    if (!rules || !settings) return this.refuse(connection, 'invalid');
    if (this.rooms.size >= MAX_ROOMS) return this.refuse(connection, 'busy');
    let code = newCode();
    while (this.rooms.has(code)) code = newCode();
    const seat = newSeat(connection);
    const room: Room = { code, game, rules, settings, round: 0, phase: 'lobby', deck: [], startAt: 0, endAt: null, finishedAt: null, seats: [seat, null], closesAt: Infinity };
    this.rooms.set(code, room);
    this.sit(connection, room, 0);
    this.stayOpen(room);
    this.share(room);
  }

  private join(connection: Connection, { game, code, token }: { game: unknown; code: unknown; token?: unknown }) {
    const room = this.find(code);
    // The same player again: their connection dropped before they heard they had the seat.
    if (room?.seats[1] && isText(token, 64) && sameToken(room.seats[1].token, token)) return this.resume(connection, { code, token, takeover: true });
    // Said before looking at the game: a returning player's link may be older than the last switch, and "full" makes them wait for their seat.
    if (room?.seats[1]) return this.refuse(connection, 'full');
    // A link that names another game doesn't open the room.
    if (!room || room.game !== game) return this.refuse(connection, 'gone');
    room.seats[1] = newSeat(connection, token);
    this.sit(connection, room, 1);
    this.share(room);
  }

  private resume(connection: Connection, { code, token, takeover }: { code: unknown; token: unknown; takeover: unknown }) {
    const room = this.find(code);
    if (!room) return this.refuse(connection, 'gone');
    const number = isText(token, 64) ? room.seats.findIndex((s) => s && sameToken(s.token, token)) : -1;
    if (number === -1) return connection.send({ t: 'taken' });
    const seat = room.seats[number]!;
    if (seat.connection) {
      if (takeover !== true) return connection.send({ t: 'taken' });
      const old = seat.connection;
      this.places.delete(old);
      this.refuse(old, 'moved');
    }
    clearTimeout(seat.awayTimer);
    seat.connection = connection;
    // This may be a new page, with nothing loaded yet.
    seat.ready = false;
    this.sit(connection, room, number as SeatNumber);
    this.share(room);
  }

  private act(room: Room, number: SeatNumber, message: Extract<ClientMessage, { t: 'answer' | 'help' }>) {
    // An action from before a restart. The player already has the new round.
    if (message.round !== room.round || room.phase !== 'playing') return;
    // The round is over, even if a busy server hasn't got to closing it yet.
    if (Date.now() > room.closesAt) return;
    const seat = room.seats[number]!;
    const early = Date.now() < room.startAt - EARLY_MS;
    if (!Number.isInteger(message.index) || message.index < seat.progress.index) return;
    if (message.t === 'answer' && !isText(message.text, room.rules.longest)) return;
    const action: Action = message.t === 'answer'
      ? { kind: 'answer', index: message.index, text: message.text }
      : { kind: 'help', index: message.index };
    const next = early ? seat.progress : advance(seat.progress, room.deck, action, room.rules);
    if (next === seat.progress) {
      // A repeated "help" is harmless. Anything else means the client has lost its place.
      if (message.t === 'answer' || message.index !== next.index) seat.connection?.send({ t: 'room', room: this.view(room) });
      return;
    }
    seat.progress = next;
    this.stayOpen(room);
    this.tell(room, { t: 'progress', round: room.round, seat: number, progress: next });
    if (next.index === room.deck.length) this.finishIn(room, GRACE_MS);
  }

  private restart(room: Room, message: { round: unknown; game: unknown; settings: unknown }) {
    // Meant for a round that has already been replaced.
    if (message.round !== room.round) return;
    // The next round is already on its way.
    if (room.phase === 'lobby' && room.seats[1]) return;
    const changed = message.game !== room.game;
    if (changed && room.phase !== 'results') return;
    const rules = rulesOf(message.game);
    const settings = rules?.readSettings(message.settings);
    if (!rules || !settings) return;
    room.settings = settings;
    if (changed) {
      room.game = message.game as GameId;
      room.rules = rules;
      // The old cards mean nothing in the new game.
      room.deck = [];
      for (const seat of room.seats) { seat!.ready = false; seat!.progress = start; }
    }
    clearTimeout(room.roundTimer);
    room.phase = 'lobby';
    this.stayOpen(room);
    this.startIfReady(room);
  }

  private ready(room: Room, number: SeatNumber, { round, game }: { round: unknown; game: unknown }) {
    const seat = room.seats[number]!;
    if (room.phase !== 'lobby' || round !== room.round || game !== room.game || seat.ready) return;
    seat.ready = true;
    this.startIfReady(room);
  }

  /** Starts a round once both players are connected and have loaded the game. Otherwise tells whoever is here where things stand. */
  private startIfReady(room: Room) {
    if (room.phase === 'lobby' && room.seats.every((seat) => seat?.connection && seat.ready)) {
      room.round += 1;
      room.phase = 'playing';
      room.deck = room.rules.buildDeck(room.settings);
      room.startAt = Date.now() + COUNTDOWN_MS;
      room.endAt = room.settings.seconds === null ? null : room.startAt + room.settings.seconds * 1000;
      room.finishedAt = null;
      room.closesAt = Infinity;
      for (const seat of room.seats) seat!.progress = start;
      if (room.endAt !== null) this.finishIn(room, room.endAt - Date.now() + GRACE_MS);
      this.stayOpen(room);
    }
    this.share(room);
  }

  /** Sets when the round closes. A later call can bring that forward, never put it off. */
  private finishIn(room: Room, delay: number) {
    const at = Date.now() + delay;
    if (at >= room.closesAt) return;
    room.closesAt = at;
    clearTimeout(room.roundTimer);
    room.roundTimer = setTimeout(() => this.finish(room), delay);
  }

  private finish(room: Room) {
    clearTimeout(room.roundTimer);
    room.phase = 'results';
    room.finishedAt = Math.max(room.startAt, Math.min(Date.now(), room.endAt ?? Infinity));
    this.stayOpen(room);
    this.share(room);
  }

  /** Restarts the countdown to closing a room nobody is using. */
  private stayOpen(room: Room) {
    clearTimeout(room.idleTimer);
    // A long timed round may outlast the usual limit, so give it until its own end.
    const roundLeft = room.phase === 'playing' && room.endAt !== null ? room.endAt - Date.now() + MINUTE : 0;
    room.idleTimer = setTimeout(() => this.end(room, 'idle'), Math.max(IDLE_MS[room.phase], roundLeft));
  }

  /** Closes a room for everyone still in it. */
  private end(room: Room, reason: EndReason) {
    clearTimeout(room.roundTimer);
    clearTimeout(room.idleTimer);
    this.rooms.delete(room.code);
    for (const seat of room.seats) {
      if (!seat) continue;
      clearTimeout(seat.awayTimer);
      if (!seat.connection) continue;
      this.places.delete(seat.connection);
      this.refuse(seat.connection, reason);
    }
  }

  private find(code: unknown) {
    return isText(code, 8) && CODE_PATTERN.test(code) ? this.rooms.get(code) : undefined;
  }

  private sit(connection: Connection, room: Room, seat: SeatNumber) {
    this.places.set(connection, { room, seat });
    connection.send({ t: 'welcome', code: room.code, seat, token: room.seats[seat]!.token });
  }

  private refuse(connection: Connection, reason: EndReason) {
    connection.send({ t: 'end', reason });
    connection.close();
  }

  private view(room: Room): RoomState {
    const { code, game, round, phase, settings, deck, startAt, endAt, finishedAt } = room;
    const seat = (s: Seat) => ({ here: s.connection !== null, ready: s.ready, progress: s.progress });
    return { code, game, round, phase, settings, deck, startAt, endAt, finishedAt, seats: [seat(room.seats[0]), room.seats[1] && seat(room.seats[1])] };
  }

  private share(room: Room) { this.tell(room, { t: 'room', room: this.view(room) }); }

  private tell(room: Room, message: ServerMessage) {
    for (const seat of room.seats) seat?.connection?.send(message);
  }
}
