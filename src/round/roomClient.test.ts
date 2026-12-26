import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { reveal } from '../../shared/answers.ts';
import { defaultSettings } from '../../shared/deck.ts';
import { flashcards } from '../../shared/games/flashcards.ts';
import { Rooms, type Connection } from '../../netlify/server/rooms.ts';
import { COUNTDOWN_MS } from '../../shared/round.ts';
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

const wait = (ms: number) => vi.advanceTimersByTime(ms);
const answer = (client: RoomClient) => {
  const { mine, room } = client.view;
  client.act({ kind: 'answer', index: mine!.index, text: reveal(room!.deck[mine!.index]!).answers[0]!.romaji });
};

function race(chosen = settings) {
  const one = new RoomClient({ t: 'create', settings: chosen }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const two = new RoomClient({ t: 'join', code: one.view.room!.code }, racing);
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
  one.restart(settings);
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
  const back = new RoomClient({ t: 'join', code: one.view.room!.code }, racing);
  back.open();
  wait(DELAY * 5);
  expect(back.view).toMatchObject({ seat: 1, mine: { index: 1, score: 1 } });
});

test('opening your own link in another tab of the same browser joins as player 2', () => {
  const one = new RoomClient({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  const two = new RoomClient({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  wait(DELAY * 8);
  expect(two.view.seat).toBe(1);
  expect(one.view.ended).toBeNull();
});

test('a connection lost right after getting a seat still gets that seat back', () => {
  const one = new RoomClient({ t: 'create', settings }, racing);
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
  const back = new RoomClient({ t: 'join', code: one.view.room!.code }, racing);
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
  const other = new RoomClient({ t: 'join', code: 'ABCDEFGH' }, racing);
  other.open();
  wait(DELAY * 5);
  expect(other.view.ended).toBe('gone');
  expect(localStorage.getItem('yomise-seat')).toBe(kept);
});

test('a guest cut off before hearing they have the seat gets it by trying again', () => {
  const one = new RoomClient({ t: 'create', settings }, racing);
  one.open();
  wait(DELAY * 4);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('localStorage', storage());
  const two = new RoomClient({ t: 'join', code: one.view.room!.code }, racing);
  two.open();
  // The server has the request, and its reply is on the way.
  wait(DELAY * 2 + 10);
  expect(one.view.room!.seats[1]).toBeNull();
  sockets[1]!.cut();
  wait(DELAY * 8);
  expect(two.view).toMatchObject({ seat: 1, status: 'open', ended: null });
  expect(two.view.room!.round).toBe(1);
});

test('a link with the wrong game is refused without losing the real seat', () => {
  const { one, two } = race();
  const { code } = one.view.room!;
  two.close();
  const lost = new RoomClient({ t: 'join', code }, { ...racing, id: 'words' });
  lost.open();
  wait(DELAY * 4);
  expect(lost.view.ended).toBe('gone');
  const back = new RoomClient({ t: 'join', code }, racing);
  back.open();
  wait(DELAY * 4);
  expect(back.view).toMatchObject({ seat: 1, status: 'open', ended: null });
});
