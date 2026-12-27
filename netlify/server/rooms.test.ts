import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { reveal } from '../../shared/answers.ts';
import { defaultSettings, type Settings } from '../../shared/deck.ts';
import { brush } from '../../shared/games/brush.ts';
import type { GameId } from '../../shared/games/types.ts';
import { numbers, readingOf, valueOf } from '../../shared/games/numbers.ts';
import { wordRules } from '../../shared/games/words.ts';
import { encode, strokesOf } from '../../shared/ink.ts';
import { type ClientMessage, GRACE_MS, type RoomState, type ServerMessage, winner } from '../../shared/protocol.ts';
import { COUNTDOWN_MS } from '../../shared/round.ts';
import { readCard } from '../../shared/words/words.ts';
import { AWAY_MS, IDLE_MS, MAX_ROOMS, Rooms } from './rooms.ts';

const settings: Settings = { ...defaultSettings, seconds: 45, hiragana: { on: true, count: 5, basic: true } };

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

function player(rooms: Rooms) {
  const inbox: ServerMessage[] = [];
  const connection = { send: (m: ServerMessage) => inbox.push(structuredClone(m)), close: () => { state.closed = true; } };
  const state = { closed: false };
  const last = <T extends ServerMessage['t']>(t: T) => inbox.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined;
  return {
    inbox, state, last,
    say: (message: ClientMessage) => rooms.receive(connection, message),
    drop: () => rooms.disconnect(connection),
    get room(): RoomState { return last('room')!.room; },
  };
}

function pair(chosen = settings) {
  const rooms = new Rooms();
  const one = player(rooms);
  const two = player(rooms);
  one.say({ t: 'create', game: 'flashcards', settings: chosen });
  const { code } = one.room;
  two.say({ t: 'join', game: 'flashcards', code });
  const go = () => vi.advanceTimersByTime(COUNTDOWN_MS);
  const answer = (who: typeof one, index: number, round = who.room.round) =>
    who.say({ t: 'answer', round, index, text: reveal(who.room.deck[index]!).answers[0]!.romaji });
  return { rooms, one, two, code, go, answer };
}

test('the round starts when player 2 joins, with the same deck for both', () => {
  const { one, two } = pair();
  expect(one.last('welcome')?.seat).toBe(0);
  expect(two.last('welcome')?.seat).toBe(1);
  expect(one.room).toEqual(two.room);
  expect(one.room).toMatchObject({ phase: 'playing', round: 1, startAt: 1_000_000 + COUNTDOWN_MS, endAt: 1_000_000 + COUNTDOWN_MS + 45_000 });
  expect(one.room.deck).toHaveLength(5);
});

test('two people joining at once: the first gets the seat, the second is told it is full', () => {
  const { rooms, code } = pair();
  const third = player(rooms);
  third.say({ t: 'join', game: 'flashcards', code });
  expect(third.last('end')?.reason).toBe('full');
  expect(third.state.closed).toBe(true);
});

test('players move on separately, and repeats never score twice', () => {
  const { one, two, go, answer } = pair();
  go();
  answer(one, 0);
  answer(one, 0);
  answer(one, 1);
  answer(two, 0);
  expect(one.last('progress')).toMatchObject({ seat: 1, progress: { index: 1, score: 1 } });
  expect(one.inbox.filter((m) => m.t === 'progress' && m.seat === 0)).toHaveLength(2);
});

test('nothing sent to a player gives away what the other typed', () => {
  const { one, two, go, answer } = pair();
  go();
  answer(one, 0);
  one.say({ t: 'help', round: 1, index: 1 });
  const typed = reveal(one.room.deck[0]!).answers[0]!.romaji;
  expect(two.inbox.filter((m) => m.t === 'progress').map((m) => Object.keys(m).toSorted())).toEqual([['progress', 'round', 'seat', 't'], ['progress', 'round', 'seat', 't']]);
  expect(JSON.stringify(two.inbox.filter((m) => m.t === 'progress'))).not.toContain(`"${typed}"`);
  expect(JSON.stringify(two.inbox)).not.toContain(one.last('welcome')!.token);
});

test('wrong, early and out-of-order answers score nothing and send the true state back', () => {
  const { one, go, answer } = pair();
  answer(one, 0);
  expect(one.last('progress')).toBeUndefined();
  go();
  const before = one.inbox.length;
  one.say({ t: 'answer', round: 1, index: 0, text: 'zzz' });
  answer(one, 3);
  expect(one.inbox.slice(before).map((m) => m.t)).toEqual(['room', 'room']);
  expect(one.room.seats[0].progress.index).toBe(0);
});

test('help costs the point', () => {
  const { one, go, answer } = pair();
  go();
  one.say({ t: 'help', round: 1, index: 0 });
  answer(one, 0);
  expect(one.last('progress')?.progress).toEqual({ index: 1, score: 0, helped: false });
});

test('time runs out: an answer already on its way counts, a later one does not', () => {
  const { one, two, go, answer } = pair();
  go();
  answer(one, 0);
  vi.advanceTimersByTime(45_000 + GRACE_MS - 50);
  answer(two, 0);
  answer(two, 1);
  vi.advanceTimersByTime(50);
  answer(one, 1);
  expect(one.room).toMatchObject({ phase: 'results', finishedAt: one.room.endAt });
  expect(one.room.seats.map((s) => s!.progress.score)).toEqual([1, 2]);
  expect(winner(one.room)).toBe(1);
});

test('clearing the deck ends the round for both, and equal scores draw', () => {
  const { one, two, go, answer } = pair({ ...settings, seconds: null });
  go();
  for (let i = 0; i < 4; i++) { answer(one, i); answer(two, i); }
  answer(one, 4);
  answer(two, 4);
  vi.advanceTimersByTime(GRACE_MS);
  expect(two.room.phase).toBe('results');
  expect(winner(two.room)).toBeNull();
});

test('only the host restarts, and old answers and timers cannot touch the new round', () => {
  const { one, two, go, answer } = pair();
  go();
  answer(one, 0);
  two.say({ t: 'restart', settings });
  expect(two.room.round).toBe(1);
  vi.advanceTimersByTime(40_000);
  one.say({ t: 'restart', settings: { ...settings, seconds: 60 } });
  expect(two.room).toMatchObject({ round: 2, phase: 'playing' });
  expect(two.room.seats.map((s) => s!.progress.index)).toEqual([0, 0]);
  go();
  answer(two, 0, 1);
  expect(two.room.seats[1]!.progress.index).toBe(0);
  vi.advanceTimersByTime(10_000);
  expect(two.room.phase).toBe('playing');
});

test('player 1 can go and share the link: the lobby waits and starts when they return', () => {
  const rooms = new Rooms();
  const one = player(rooms);
  one.say({ t: 'create', game: 'flashcards', settings });
  const { token } = one.last('welcome')!;
  const { code } = one.room;
  one.drop();
  vi.advanceTimersByTime(5 * 60_000);
  const two = player(rooms);
  two.say({ t: 'join', game: 'flashcards', code });
  expect(two.room.phase).toBe('lobby');
  const back = player(rooms);
  back.say({ t: 'resume', game: 'flashcards', code, token, takeover: true });
  expect(back.last('welcome')?.seat).toBe(0);
  expect(two.room.phase).toBe('playing');
});

test('a dropped player gets their seat and score back mid-round', () => {
  const { rooms, one, two, code, go, answer } = pair();
  go();
  answer(two, 0);
  two.drop();
  expect(one.room.seats[1]!.here).toBe(false);
  const back = player(rooms);
  back.say({ t: 'resume', game: 'flashcards', code, token: two.last('welcome')!.token, takeover: false });
  expect(back.room.seats[1]).toMatchObject({ here: true, progress: { index: 1, score: 1 } });
  vi.advanceTimersByTime(AWAY_MS / 2);
  expect(back.room.phase).toBe('playing');
});

test('a seat in use is only taken over by the tab that owns it', () => {
  const { rooms, one, code } = pair();
  const { token } = one.last('welcome')!;
  const other = player(rooms);
  other.say({ t: 'resume', game: 'flashcards', code, token, takeover: false });
  expect(other.last('taken')).toBeDefined();
  const guess = player(rooms);
  guess.say({ t: 'resume', game: 'flashcards', code, token: 'f'.repeat(32), takeover: true });
  expect(guess.last('taken')).toBeDefined();
  const reload = player(rooms);
  reload.say({ t: 'resume', game: 'flashcards', code, token, takeover: true });
  expect(reload.last('welcome')?.seat).toBe(0);
  expect(one.last('end')?.reason).toBe('moved');
  one.drop();
  expect(reload.room.seats[0].here).toBe(true);
});

test('with no time limit, a round ends if a player stays away', () => {
  const { one, two, go } = pair({ ...settings, seconds: null });
  go();
  two.drop();
  vi.advanceTimersByTime(AWAY_MS);
  expect(one.room.phase).toBe('results');
});

test('a timed round keeps going while a player is away', () => {
  const { one, two, go } = pair({ ...settings, seconds: 180 });
  go();
  two.drop();
  vi.advanceTimersByTime(AWAY_MS * 2);
  expect(one.room.phase).toBe('playing');
});

test('a second player clearing the deck cannot put off the end', () => {
  const { one, two, go, answer } = pair({ ...settings, seconds: null });
  go();
  for (let i = 0; i < 5; i++) answer(one, i);
  vi.advanceTimersByTime(GRACE_MS - 100);
  for (let i = 0; i < 5; i++) answer(two, i);
  vi.advanceTimersByTime(100);
  expect(one.room.phase).toBe('results');
});

test('a malformed token is refused without an error', () => {
  const { rooms, code } = pair();
  const odd = player(rooms);
  odd.say({ t: 'resume', game: 'flashcards', code, token: 'é'.repeat(32), takeover: true });
  expect(odd.last('taken')).toBeDefined();
});

test('leaving closes the room for both', () => {
  const { rooms, one, two } = pair();
  two.say({ t: 'leave' });
  expect(two.state.closed).toBe(true);
  expect(one.last('end')?.reason).toBe('left');
  expect(rooms.size).toBe(0);
  vi.runAllTimers();
});

test('quiet rooms close their sockets, so they stop using credits', () => {
  const { rooms, one, two, go } = pair();
  go();
  vi.advanceTimersByTime(45_000 + GRACE_MS);
  expect(rooms.size).toBe(1);
  vi.advanceTimersByTime(IDLE_MS.results);
  expect([one, two].map((p) => p.last('end')?.reason)).toEqual(['idle', 'idle']);
  expect(rooms.size).toBe(0);

  const alone = player(rooms);
  alone.say({ t: 'create', game: 'flashcards', settings });
  vi.advanceTimersByTime(IDLE_MS.lobby);
  expect(alone.state.closed).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test('a long timed round is not cut off as idle', () => {
  const { one, go } = pair({ ...settings, seconds: 3600 });
  go();
  vi.advanceTimersByTime(3600_000 - 1000);
  expect(one.room.phase).toBe('playing');
  vi.advanceTimersByTime(1000 + GRACE_MS);
  expect(one.room.phase).toBe('results');
});

test('bad input is refused quietly', () => {
  const rooms = new Rooms();
  const one = player(rooms);
  for (const junk of [null, 1, 'x', {}, { t: 'nope' }, { t: 'answer' }, { t: 'ping', at: 'x' }]) one.say(junk as never);
  expect(one.inbox).toEqual([]);
  one.say({ t: 'create', game: 'flashcards', settings: { seconds: 1 } as never });
  expect(one.last('end')?.reason).toBe('invalid');
  const two = player(rooms);
  two.say({ t: 'join', game: 'flashcards', code: '../../etc' });
  expect(two.last('end')?.reason).toBe('gone');
  const full = Array.from({ length: MAX_ROOMS + 1 }, () => { const p = player(rooms); p.say({ t: 'create', game: 'flashcards', settings }); return p; });
  expect(full.at(-1)!.last('end')?.reason).toBe('busy');
});

test('an answer after the grace period never counts, even if the closing timer is late', () => {
  const { one, go, answer } = pair();
  go();
  answer(one, 0);
  // The clock moves on, but no timer has run yet, as on a busy server.
  vi.setSystemTime(one.room.endAt! + GRACE_MS + 5);
  answer(one, 1);
  vi.advanceTimersByTime(60_000);
  expect(one.room).toMatchObject({ phase: 'results' });
  expect(one.room.seats[0].progress.score).toBe(1);
});

test('a guest seat goes only to the token that asked for it', () => {
  const rooms = new Rooms();
  const [one, two, again, other] = [player(rooms), player(rooms), player(rooms), player(rooms)];
  one.say({ t: 'create', game: 'flashcards', settings });
  const { code } = one.room;
  const token = 'a'.repeat(32);
  two.say({ t: 'join', game: 'flashcards', code, token });
  two.drop();
  other.say({ t: 'join', game: 'flashcards', code, token: 'b'.repeat(32) });
  expect(other.last('end')?.reason).toBe('full');
  again.say({ t: 'join', game: 'flashcards', code, token });
  expect(again.last('welcome')).toMatchObject({ seat: 1, token });
  expect(again.room.round).toBe(1);
});

test('a made-up token that is not a real one is replaced', () => {
  const rooms = new Rooms();
  const [one, two] = [player(rooms), player(rooms)];
  one.say({ t: 'create', game: 'flashcards', settings });
  two.say({ t: 'join', game: 'flashcards', code: one.room.code, token: 'easy' });
  expect(two.last('welcome')?.token).toMatch(/^[0-9a-f]{32}$/);
});

test('a room only opens for its own game', () => {
  const rooms = new Rooms();
  const host = player(rooms);
  host.say({ t: 'create', game: 'flashcards', settings });
  const { code } = host.room;
  expect(host.room.game).toBe('flashcards');
  const { token } = host.last('welcome')!;
  for (const game of ['words', 'constructor', undefined, 7] as unknown as 'flashcards'[]) {
    const lost = player(rooms);
    lost.say({ t: 'join', game, code });
    expect(lost.last('end')?.reason).toBe('gone');
    const back = player(rooms);
    back.say({ t: 'resume', game, code, token, takeover: true });
    expect(back.last('end')?.reason).toBe('gone');
    const maker = player(rooms);
    maker.say({ t: 'create', game: (String(game) === 'words' ? 'nope' : game) as 'flashcards', settings });
    expect(maker.last('end')?.reason).toBe('invalid');
  }
  expect(rooms.size).toBe(1);
  expect(host.room.seats[1]).toBeNull();
});

const draw = (card: string) => encode([...card].flatMap((char, i) => strokesOf(char)!.map((stroke) => stroke.map(([x, y]) => [x + i, y] as const))));
test.each([
  { game: 'brush', settings: { ...brush.defaults, hiragana: { on: true, count: 6, basic: false }, kanji: { on: true, count: 4, level: 1 } }, solve: draw, wrong: draw('の') },
  { game: 'numbers', settings: { ...numbers.defaults, limit: 1e12, count: 10 }, solve: (card: string) => readingOf(valueOf(card)).join(''), wrong: 'zzz' },
  { game: 'numbers', settings: { ...numbers.defaults, kanji: true, limit: 1e12, count: 10 }, solve: (card: string) => String(valueOf(card)), wrong: '0' },
  { game: 'words', settings: wordRules.defaults, solve: (card: string) => readCard(card)!.word.english[0]!, wrong: 'zzz' },
] as { game: GameId; settings: Settings; solve: (card: string) => string; wrong: string }[])('a race of $game: the server judges every answer', ({ game, settings: chosen, solve, wrong }) => {
  const rooms = new Rooms();
  const [one, two] = [player(rooms), player(rooms)];
  one.say({ t: 'create', game, settings: chosen });
  two.say({ t: 'join', game, code: one.room.code });
  expect(two.room.deck).toEqual(one.room.deck);
  vi.advanceTimersByTime(COUNTDOWN_MS);
  const { deck, round } = one.room;
  const say = (who: typeof one, index: number, text: string) => who.say({ t: 'answer', round, index, text });
  say(one, 0, wrong === solve(deck[0]!) ? 'x' : wrong);
  say(one, 0, 'A'.repeat(5000));
  expect(one.last('progress')).toBeUndefined();
  two.say({ t: 'help', round, index: 0 });
  say(two, 0, solve(deck[0]!));
  deck.forEach((card, i) => say(one, i, solve(card)));
  vi.advanceTimersByTime(GRACE_MS);
  expect(one.room.phase).toBe('results');
  expect(one.room.seats.map((seat) => seat!.progress.score)).toEqual([deck.length, 0]);
  // What a player wrote never reaches the other one.
  const heard = two.inbox.filter((m) => m.t === 'progress');
  expect(heard.length).toBeGreaterThan(0);
  for (const message of heard) {
    expect(Object.keys(message).toSorted()).toEqual(['progress', 'round', 'seat', 't']);
    expect(Object.keys(message.progress).toSorted()).toEqual(['helped', 'index', 'score']);
  }
});
