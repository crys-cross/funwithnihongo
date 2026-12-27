import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { reveal } from '../../shared/answers.ts';
import { defaultSettings } from '../../shared/deck.ts';
import { flashcards } from '../../shared/games/flashcards.ts';
import { wordRules } from '../../shared/games/words.ts';
import { Rooms, type Connection } from '../../server/rooms.ts';
import { COUNTDOWN_MS } from '../../shared/round.ts';
import { roomAddress } from './raceServer.ts';
import { RoomClient } from './roomClient.ts';

// The real client and the real rooms, joined by a pretend network with a delay.
const DELAY = 150;
const racing = { id: 'flashcards', rules: flashcards } as const;
let rooms: Rooms;
let sockets: FakeSocket[];

class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  connection: Connection = {
    send: (m) => { const data = JSON.stringify(m); setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data }); }, DELAY); },
    close: () => { setTimeout(() => this.cut(), DELAY); },
  };
  constructor() {
    sockets.push(this);
    setTimeout(() => { this.readyState = 1; this.onopen?.(); }, DELAY);
  }
  send(data: string) { setTimeout(() => { if (this.readyState === 1) rooms.receive(this.connection, JSON.parse(data)); }, DELAY); }
  close() { this.cut(); }
  cut() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    rooms.disconnect(this.connection);
    this.onclose?.();
  }
}

const storage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => map.set(k, v), removeItem: (k: string) => map.delete(k) };
};
const settings = { ...defaultSettings, seconds: 45, hiragana: { on: true, count: 6, basic: true } };

beforeEach(() => {
  vi.useFakeTimers({ now: 5_000_000 });
  rooms = new Rooms();
  sockets = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('location', { protocol: 'http:', host: 'test' });
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Opens a race with its game already loaded. */
const enter = (goal: ConstructorParameters<typeof RoomClient>[0], game = racing) => {
  const client = new RoomClient(goal, game.id);
  client.useGame(game);
  return client;
};
const wait = (ms: number) => vi.advanceTimersByTime(ms);
const answer = (client: RoomClient) => {
  const { mine, room } = client.view;
  client.act({ kind: 'answer', index: mine!.index, text: reveal(room!.deck[mine!.index]!).answers[0]!.romaji });
};

function race(chosen = settings) {
  const one = enter({ t: 'create', settings: chosen }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const two = enter({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  wait(DELAY * 4 + COUNTDOWN_MS);
  return { one, two, first: sockets[0]!, second: sockets[1]! };
}

test('a full race: answers show at once, and both sides agree afterwards', () => {
  const { one, two } = race();
  expect(one.view).toMatchObject({ seat: 0, status: 'open' });
  expect(two.view).toMatchObject({ seat: 1, status: 'open' });
  expect(two.view.room!.deck).toEqual(one.view.room!.deck);
  answer(one); answer(one); answer(two);
  expect(one.view.mine).toMatchObject({ index: 2, score: 2 });
  expect(one.view.room!.seats[0].progress.index).toBe(0);
  wait(DELAY * 2);
  expect(one.view.room!.seats.map((s) => s!.progress.score)).toEqual([2, 1]);
  expect(two.view.room).toEqual(one.view.room);
});

test('answers typed while the connection is down arrive after it returns', () => {
  const { one, first } = race();
  answer(one);
  first.cut();
  answer(one);
  one.act({ kind: 'help', index: 2 });
  answer(one);
  expect(one.view.status).toBe('retrying');
  wait(DELAY * 8);
  expect(one.view.status).toBe('open');
  expect(one.view.room!.seats[0].progress).toEqual({ index: 3, score: 2, helped: false });
  expect(one.view.mine).toEqual(one.view.room!.seats[0].progress);
});

test('a restart throws away answers meant for the old round', () => {
  const { one, two } = race();
  one.restart('flashcards', settings);
  answer(two);
  wait(DELAY * 4);
  expect(two.view.room!.round).toBe(2);
  expect(two.view.mine).toEqual({ index: 0, score: 0, helped: false });
});

test('the clock offset is close to the truth', () => {
  const { one } = race();
  expect(Math.abs(one.view.offset)).toBeLessThanOrEqual(1);
});

test('when the server forgets the room, the player is told', () => {
  const { one, first } = race();
  rooms = new Rooms();
  first.cut();
  wait(DELAY * 6);
  expect(one.view.ended).toBe('gone');
});

test('closing the tab and opening the link again gives the seat back', () => {
  const { one, two } = race();
  answer(two);
  wait(DELAY * 2);
  two.close();
  wait(1000);
  vi.stubGlobal('sessionStorage', storage());
  const back = enter({ t: 'join', code: one.view.room!.code }, racing);
  back.open();
  wait(DELAY * 5);
  expect(back.view).toMatchObject({ seat: 1, mine: { index: 1, score: 1 } });
});

test('opening your own link in another tab of the same browser joins as player 2', () => {
  const one = enter({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  const two = enter({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  wait(DELAY * 8);
  expect(two.view.seat).toBe(1);
  expect(one.view.ended).toBeNull();
});

test('a connection lost right after getting a seat still gets that seat back', () => {
  const one = enter({ t: 'create', settings }, racing);
  one.open();
  const hear = sockets[0]!.onmessage!;
  sockets[0]!.onmessage = (event) => {
    hear(event);
    if (event.data.includes('"welcome"')) sockets[0]!.cut();
  };
  wait(DELAY * 10);
  expect(one.view).toMatchObject({ seat: 0, status: 'open', ended: null });
  expect(rooms.size).toBe(1);
});

test('a tab that vanished without closing: opening the link again waits for the seat', () => {
  const { one, second } = race();
  const kept = localStorage;
  const silent = { ...second.connection };
  second.onmessage = () => {};
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', kept);
  const back = enter({ t: 'join', code: one.view.room!.code }, racing);
  back.open();
  wait(5000);
  expect(back.view).toMatchObject({ seat: null, ended: null });
  expect(silent).toBeDefined();
  rooms.disconnect(second.connection);
  wait(5000);
  expect(back.view).toMatchObject({ seat: 1, status: 'open' });
});

test('a corrected device clock is noticed', () => {
  const { one } = race();
  const later = Date.now() + 60_000;
  vi.setSystemTime(later);
  const real = rooms.receive.bind(rooms);
  // Only this device moved, so the server still answers with the old time.
  rooms.receive = (connection, raw) => real({ ...connection, send: (m) => connection.send(m.t === 'pong' ? { ...m, now: m.now - 60_000 } : m) }, raw);
  wait(11_000);
  expect(Math.abs(one.view.offset + 60_000)).toBeLessThanOrEqual(DELAY * 2);
});

test('coming back after a drop is marked as catching up, and live answers are not', () => {
  const { one, two, first } = race();
  const { sync } = one.view;
  answer(two);
  wait(DELAY * 3);
  expect(one.view.sync).toBe(sync);
  first.cut();
  answer(two);
  answer(two);
  // The new sync number arrives together with the answers that were missed, never after them.
  const seen: string[] = [];
  one.subscribe(() => seen.push(`${one.view.sync - sync}:${one.view.room!.seats[1]!.progress.index}`));
  wait(DELAY * 8);
  expect(one.view.room!.seats[1]!.progress.index).toBe(3);
  expect(seen).not.toContain('0:3');
  expect(seen).toContain('1:3');
  answer(two);
  wait(DELAY * 3);
  expect(one.view.sync).toBe(sync + 1);
});

test('looking a card up while offline still costs the point, however soon the answer follows', () => {
  const { one, first } = race();
  first.cut();
  one.act({ kind: 'help', index: 0 });
  // Open again, but the room hasn't arrived.
  wait(DELAY + 10);
  expect(sockets.at(-1)!.readyState).toBe(1);
  answer(one);
  wait(DELAY * 8);
  expect(one.view.room!.seats[0].progress).toEqual({ index: 1, score: 0, helped: false });
});

test('a pile of answers is sent slowly enough that the server never hangs up', () => {
  const { one, first } = race({ ...settings, hiragana: { on: true, count: 20, basic: true } });
  first.cut();
  for (let i = 0; i < 14; i++) { one.act({ kind: 'help', index: i }); answer(one); }
  const heard: number[] = [];
  const real = rooms.receive.bind(rooms);
  rooms.receive = (connection, raw) => { heard.push(Date.now()); real(connection, raw); };
  wait(6000);
  expect(one.view.room!.seats[0].progress).toEqual({ index: 14, score: 0, helped: false });
  for (const at of heard) expect(heard.filter((t) => t >= at && t < at + 1000).length).toBeLessThan(20);
});

test('leaving while offline still tells the other player', () => {
  const { one, two, second } = race();
  second.cut();
  two.leave();
  wait(DELAY * 8);
  expect(one.view.ended).toBe('left');
  expect(rooms.size).toBe(0);
});

test('a connection that goes silent is replaced', () => {
  const { one, first } = race();
  first.onmessage = () => {};
  first.send = () => {};
  answer(one);
  expect(one.view.status).toBe('open');
  wait(20_000);
  expect(sockets.at(-1)).not.toBe(first);
  expect(one.view.status).toBe('open');
  expect(one.view.room!.seats[0].progress).toMatchObject({ index: 1, score: 1 });
});

test('an old invitation in another tab leaves a running race alone', () => {
  const { two } = race();
  const kept = localStorage.getItem('yomise-seat');
  expect(kept).toContain(two.view.room!.code);
  vi.stubGlobal('sessionStorage', storage());
  const other = enter({ t: 'join', code: 'ABCDEFGH' }, racing);
  other.open();
  wait(DELAY * 5);
  expect(other.view.ended).toBe('gone');
  expect(localStorage.getItem('yomise-seat')).toBe(kept);
});

test('a guest cut off before hearing they have the seat gets it by trying again', () => {
  const one = enter({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const two = enter({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  // The server has the request, and its reply is on the way.
  wait(DELAY * 2 + 10);
  expect(one.view.room!.seats[1]).toBeNull();
  sockets[1]!.cut();
  wait(DELAY * 8);
  expect(two.view).toMatchObject({ seat: 1, status: 'open', ended: null });
  expect(two.view.room!.round).toBe(1);
});

test('a new player with a link for the wrong game is refused', () => {
  const one = enter({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const lost = enter({ t: 'join', code: one.view.room!.code }, words);
  lost.open();
  wait(DELAY * 4);
  expect(lost.view.ended).toBe('gone');
  expect(one.view.room!.seats[1]).toBeNull();
});

const words = { id: 'words', rules: wordRules } as unknown as typeof racing;
/** Player 1 picks Crayon Words after a finished race. */
function switched() {
  const all = race();
  wait(46_000);
  expect(all.one.view.room!.phase).toBe('results');
  all.one.restart('words', wordRules.defaults);
  wait(DELAY * 2);
  return all;
}

test('a rematch at another stall waits for both devices, on the same connections', () => {
  const { one, two } = switched();
  expect(two.view).toMatchObject({ status: 'open', seat: 1, room: { game: 'words', phase: 'lobby' } });
  one.useGame(words);
  wait(20_000);
  expect(one.view.room!.phase).toBe('lobby');
  two.useGame(words);
  wait(DELAY * 2);
  expect(one.view.room).toMatchObject({ phase: 'playing', round: 2 });
  expect(two.view.room).toEqual(one.view.room);
  expect(sockets).toHaveLength(2);
});

test('a connection lost while the new game loads still gets into the round', () => {
  const { one, two, second } = switched();
  one.useGame(words);
  second.cut();
  two.useGame(words);
  wait(DELAY * 8);
  expect(two.view).toMatchObject({ status: 'open', room: { game: 'words', phase: 'playing' } });
});

test('an answer kept from before the switch never reaches the new game', () => {
  const { one, two, first, second } = race();
  second.cut();
  answer(two);
  // Player 2 can't get through until the round is over.
  const real = rooms.receive.bind(rooms);
  rooms.receive = (connection, raw) => { if (connection === first.connection) real(connection, raw); };
  wait(46_000);
  rooms.receive = real;
  one.restart('words', wordRules.defaults);
  one.useGame(words);
  wait(12_000);
  two.useGame(words);
  wait(DELAY * 4);
  expect(two.view.room).toMatchObject({ game: 'words', phase: 'playing', round: 2 });
  expect(two.view.mine).toEqual({ index: 0, score: 0, helped: false });
});

test('reloading with a link from before the switch gives the seat back, in the new game', () => {
  const { one, two } = switched();
  one.useGame(words);
  two.close();
  const back = enter({ t: 'join', code: one.view.room!.code }, racing);
  back.open();
  wait(DELAY * 4);
  expect(back.view).toMatchObject({ seat: 1, ended: null, room: { game: 'words', phase: 'lobby' } });
  back.useGame(words);
  wait(DELAY * 4);
  expect(back.view.room!.phase).toBe('playing');
});

test('with storage blocked, a switch and a dropped connection still work', () => {
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
  vi.stubGlobal('sessionStorage', blocked);
  vi.stubGlobal('localStorage', blocked);
  const one = enter({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', blocked);
  vi.stubGlobal('localStorage', blocked);
  const two = enter({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  wait(52_000);
  one.restart('words', wordRules.defaults);
  wait(DELAY * 2);
  sockets[1]!.cut();
  one.useGame(words);
  two.useGame(words);
  wait(DELAY * 8);
  expect(two.view).toMatchObject({ seat: 1, room: { game: 'words', phase: 'playing' } });
});

test('waiting for a game to load never floods the server', () => {
  const { one, two } = switched();
  const heard: unknown[] = [];
  const real = rooms.receive.bind(rooms);
  rooms.receive = (connection, raw) => { heard.push(raw); real(connection, raw); };
  one.useGame(words);
  wait(10_000);
  two.useGame(words);
  wait(1000);
  expect(heard.filter((m) => (m as { t: string }).t === 'ready')).toHaveLength(2);
});

test('a race can connect before its game has loaded, and waits for it', () => {
  const one = new RoomClient({ t: 'create', settings }, 'flashcards');
  one.open();
  wait(DELAY * 4);
  expect(one.view.room!.phase).toBe('lobby');
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const two = enter({ t: 'join', code: one.view.room!.code });
  two.open();
  wait(DELAY * 8);
  expect(two.view.room!.phase).toBe('lobby');
  one.useGame(racing);
  wait(DELAY * 4);
  expect(two.view.room!.phase).toBe('playing');
});

test('after a switch, the first invitation in a new tab waits for the seat of a tab that vanished', () => {
  const { one, second } = switched();
  one.useGame(words);
  // Player 2's tab is gone, but the server hasn't noticed yet.
  second.onmessage = () => {};
  second.send = () => {};
  vi.stubGlobal('sessionStorage', storage());
  const back = enter({ t: 'join', code: one.view.room!.code });
  back.open();
  wait(3000);
  expect(back.view).toMatchObject({ seat: null, ended: null });
  rooms.disconnect(second.connection);
  wait(5000);
  expect(back.view).toMatchObject({ seat: 1, room: { game: 'words' } });
});

describe('when the server never answers', () => {
  /** How long a new player waits before being told, in seconds. */
  const patience = () => {
    vi.stubGlobal('WebSocket', class { static OPEN = 1; readyState = 0; onclose?: () => void; constructor() { setTimeout(() => this.onclose?.(), DELAY); } close() {} });
    const client = enter({ t: 'create', settings });
    client.open();
    let seconds = 0;
    while (!client.view.ended && seconds < 600) { wait(1000); seconds++; }
    expect(client.view.ended).toBe('unreachable');
    return seconds;
  };
  afterEach(() => { vi.unstubAllEnvs(); });

  test('a server on this computer gets a minute', () => {
    vi.stubEnv('VITE_RACE_SERVER', '');
    expect(patience()).toBeLessThan(70);
  });

  test('the live server gets three, because it may be asleep', () => {
    vi.stubEnv('VITE_RACE_SERVER', 'https://races.example');
    expect(patience()).toBeGreaterThan(175);
  });
});

test('races connect to the live server when there is one, and to this computer when not', () => {
  vi.stubEnv('VITE_RACE_SERVER', '');
  expect(roomAddress()).toBe('ws://test/api/room');
  vi.stubEnv('VITE_RACE_SERVER', 'https://races.example');
  expect(roomAddress()).toBe('wss://races.example/api/room');
  vi.unstubAllEnvs();
});
