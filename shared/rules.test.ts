import { describe, expect, test } from 'vitest';
import { continuesReading, isCorrect, reveal } from './answers.ts';
import { buildDeck, deckSize, defaultSettings, pool, readSettings, scriptOf, type Level, type Settings } from './deck.ts';
import { flashcards } from './games/flashcards.ts';
import { hiragana, katakana } from './kana.ts';
import { advance, start } from './round.ts';

const settings = (change: Partial<Settings>): Settings => ({ ...structuredClone(defaultSettings), ...change });
const kanjiAt = (level: Level) => pool(settings({ kanji: { on: true, count: null, level } }), 'kanji');
const everything = [...hiragana.all, ...katakana.all, ...([5, 4, 3, 2, 1] as Level[]).flatMap(kanjiAt)];

describe('decks', () => {
  test('kana counts', () => {
    expect([hiragana.basic.length, hiragana.all.length, new Set(hiragana.all).size]).toEqual([46, 104, 104]);
    expect([katakana.basic.length, new Set(katakana.all).size]).toEqual([46, 104]);
    expect(katakana.all).toContain('ガ');
    expect(katakana.all).toContain('キャ');
  });

  test('kanji counts, with no kanji in two levels', () => {
    const sets = ([5, 4, 3, 2, 1] as Level[]).map(kanjiAt);
    expect(sets.map((s) => s.length)).toEqual([79, 166, 367, 367, 1232]);
    expect(new Set(sets.flat()).size).toBe(sets.flat().length);
  });

  test('draws the numbers asked for, without repeats', () => {
    const s = settings({ hiragana: { on: true, count: 10, basic: false }, katakana: { on: true, count: null, basic: true }, kanji: { on: true, count: 5, level: 5 } });
    for (let i = 0; i < 50; i++) {
      const deck = buildDeck(s);
      expect(deck).toHaveLength(61);
      expect(new Set(deck).size).toBe(61);
      expect(['hiragana', 'katakana', 'kanji'].map((k) => deck.filter((c) => scriptOf(c) === k).length)).toEqual([10, 46, 5]);
    }
    expect(deckSize(s)).toBe(61);
  });

  test('settings from outside are checked', () => {
    expect(readSettings(defaultSettings)).toEqual(defaultSettings);
    expect(readSettings({ ...defaultSettings, seconds: null })?.seconds).toBeNull();
    for (const bad of [null, 'x', {}, { ...defaultSettings, seconds: 5 }, { ...defaultSettings, seconds: 45.5 },
      { ...defaultSettings, hiragana: { on: true, count: 47, basic: true } },
      { ...defaultSettings, hiragana: { on: true, count: 0, basic: true } },
      { ...defaultSettings, kanji: { on: true, count: 1, level: 6 } },
      { ...defaultSettings, hiragana: { on: false, count: null, basic: true } }]) {
      expect(readSettings(bad)).toBeNull();
    }
    const leftover = { ...defaultSettings, kanji: { on: false, count: 9999, level: 5 } };
    expect(readSettings(leftover)?.kanji).toEqual({ on: false, count: 10, level: 5 });
  });
});

describe('answers', () => {
  test.each([
    ['か', 'ka'], ['か', 'KA '], ['か', 'か'], ['か', 'カ'], ['カ', 'ｋａ'], ['カ', 'か'],
    ['し', 'shi'], ['し', 'si'], ['つ', 'tsu'], ['つ', 'tu'], ['ふ', 'fu'], ['ふ', 'hu'], ['ち', 'chi'], ['ち', 'ti'],
    ['じ', 'ji'], ['じ', 'zi'], ['ぢ', 'ji'], ['ぢ', 'di'], ['づ', 'zu'], ['づ', 'du'], ['を', 'o'], ['を', 'wo'], ['ヲ', 'wo'],
    ['ん', 'n'], ['ん', 'nn'], ['きゃ', 'kya'], ['しゃ', 'sha'], ['しゃ', 'sya'], ['じょ', 'jo'], ['ジョ', 'zyo'], ['ちゅ', 'chu'], ['ちゅ', 'tyu'],
    ['食', 'shoku'], ['食', 'jiki'], ['食', 'ta'], ['食', 'taberu'], ['食', 'たべる'], ['食', 'ta.beru'], ['女', 'onna'],
    ['学', 'gaku'], ['高', 'kou'], ['高', 'kō'], ['大', 'ōkii'], ['大', 'ookii'], ['本', 'hon'],
  ])('%s accepts %s', (char, typed) => expect(isCorrect(char, typed)).toBe(true));

  test.each([['か', 'k'], ['か', 'ki'], ['か', ''], ['な', 'n'], ['お', 'oo'], ['食', 'tab'], ['食', 'eat'], ['食', '食'], ['さ', 'sa sa']])(
    '%s rejects %s', (char, typed) => expect(isCorrect(char, typed)).toBe(false));

  test('every card can be answered by what its help shows', () => {
    const stuck = everything.filter((char) => {
      const { answers } = reveal(char);
      return answers.length === 0 || answers.some((a) => !isCorrect(char, a.romaji) || !isCorrect(char, a.kana));
    });
    expect(stuck).toEqual([]);
  });

  test('leftover typing from a longer reading is recognised', () => {
    expect(['tab', 'tabe', 'taberu'].every((t) => continuesReading('食', t))).toBe(true);
    expect(continuesReading('ん', 'nn')).toBe(true);
    expect(continuesReading('食', 'tak')).toBe(false);
    expect(continuesReading('か', 'kas')).toBe(false);
  });
});

test('advance: right answers score, help costs the point, repeats do nothing', () => {
  const deck = ['か', 'き'];
  expect(advance(start, deck, { kind: 'answer', index: 0, text: 'ki' }, flashcards)).toBe(start);
  const one = advance(start, deck, { kind: 'answer', index: 0, text: 'ka' }, flashcards);
  expect(one).toEqual({ index: 1, score: 1, helped: false });
  expect(advance(one, deck, { kind: 'answer', index: 0, text: 'ka' }, flashcards)).toBe(one);
  const helped = advance(one, deck, { kind: 'help', index: 1 }, flashcards);
  expect(advance(helped, deck, { kind: 'help', index: 1 }, flashcards)).toBe(helped);
  const done = advance(helped, deck, { kind: 'answer', index: 1, text: 'ki' }, flashcards);
  expect(done).toEqual({ index: 2, score: 1, helped: false });
  expect(advance(done, deck, { kind: 'answer', index: 2, text: 'ka' }, flashcards)).toBe(done);
});
