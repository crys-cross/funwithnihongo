import { describe, expect, test } from 'vitest';
import { wordRules, type WordSettings, wordsIn } from './games/words.ts';
import { cardOf, categories, continuesMeaning, isMeaning, readCard, words } from './words/words.ts';

const pick = (change: Partial<WordSettings['scripts']>, on: string[] = categories, count: number | null = null): WordSettings => ({
  seconds: 60,
  scripts: { hiragana: false, katakana: false, kanji: false, ...change },
  categories: Object.fromEntries(categories.map((c) => [c, { on: on.includes(c), count }])) as WordSettings['categories'],
});
const card = (id: string) => { const word = words.find((w) => w.id === id)!; return cardOf(word, word.forms.katakana ? 'katakana' : 'hiragana'); };

test('eight categories of at least fifty words, with no repeats', () => {
  expect(categories).toHaveLength(8);
  for (const category of categories) expect([category, words.filter((w) => w.category === category).length >= 50]).toEqual([category, true]);
  expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
});

test('every word is written the way its box says', () => {
  const kana = { hiragana: /^[ぁ-ゖー]+$/, katakana: /^[ァ-ヺー]+$/ };
  expect(words.filter(({ forms }) => (forms.hiragana && !kana.hiragana.test(forms.hiragana)) || (forms.katakana && !kana.katakana.test(forms.katakana)))).toEqual([]);
  expect(words.filter(({ forms }) => forms.kanji && !/[\u4e00-\u9fff]/.test(forms.kanji))).toEqual([]);
  expect(words.filter(({ english }) => english.some((e) => !/^[a-z]+( [a-z]+)*$/.test(e)))).toEqual([]);
});

test('every accepted answer works, with or without "to" or "the"', () => {
  const stuck = words.flatMap((word) => word.english.flatMap((english) => [english, `to ${english}`, `the ${english}`, english.toUpperCase()].filter((typed) => !isMeaning(cardOf(word, Object.keys(word.forms)[0] as 'kanji'), typed))));
  expect(stuck).toEqual([]);
});

test.each([
  ['food/オレンジジュース', 'orange juice', true], ['food/オレンジジュース', 'Orange-Juice ', true], ['food/オレンジジュース', 'orange', false],
  ['actions/たべる', 'eat', true], ['actions/たべる', 'to eat', true], ['actions/たべる', 'eats', false], ['actions/たべる', 'drink', false],
  ['food/りんご', 'an apple', true], ['food/りんご', 'apples', true], ['food/いちご', 'strawberries', true], ['food/トマト', 'tomatoes', true],
  ['food/トマト', 'to', false], ['food/トマト', '', false], ['nature/はな', 'nose', false], ['body/はな', 'nose', true], ['nope/はな', 'nose', false],
])('%s takes "%s": %s', (id, typed, right) => expect(isMeaning(id.startsWith('nope') ? `${id}:hiragana` : card(id), typed)).toBe(right));

test('the end of a plural is recognised as left over', () => {
  expect(continuesMeaning(card('food/りんご'), 'apples')).toBe(true);
  expect(continuesMeaning(card('food/りんご'), 'applet')).toBe(false);
});

describe('decks', () => {
  test('only the ticked writing appears, and each word once', () => {
    for (const on of [['hiragana'], ['katakana'], ['kanji'], ['hiragana', 'kanji'], ['hiragana', 'katakana', 'kanji']]) {
      const settings = pick(Object.fromEntries(on.map((s) => [s, true])));
      const deck = wordRules.buildDeck(settings).map((c) => readCard(c)!);
      expect(deck).toHaveLength(wordRules.deckSize(settings));
      expect(new Set(deck.map((c) => c.word.id)).size).toBe(deck.length);
      expect(deck.filter((c) => !on.includes(c.script))).toEqual([]);
    }
  });
  test('words with both forms ticked turn up in either', () => {
    const seen = new Set(Array.from({ length: 40 }, () => wordRules.buildDeck(pick({ hiragana: true, kanji: true }, ['actions'])).find((c) => c.startsWith('actions/たべる'))));
    expect(seen).toEqual(new Set(['actions/たべる:hiragana', 'actions/たべる:kanji']));
  });
  test('draws the number asked for from each category', () => {
    expect(wordRules.buildDeck(pick({ hiragana: true }, ['food', 'animals'], 5))).toHaveLength(10);
  });
  test('settings from outside are checked', () => {
    expect(wordRules.readSettings(wordRules.defaults)).toEqual(wordRules.defaults);
    // No action is a loanword, so that alone can't make a deck. Beside another category it's harmless.
    expect(wordsIn(pick({ katakana: true }), 'actions')).toEqual([]);
    expect(wordRules.readSettings(pick({ katakana: true }, ['actions'], 3))).toBeNull();
    expect(wordRules.deckSize(wordRules.readSettings(pick({ katakana: true }, ['actions', 'food'], 3))!)).toBe(3);
    const good = pick({ hiragana: true });
    for (const bad of [null, 'x', {}, pick({}), pick({ hiragana: true }, []), pick({ hiragana: true }, ['food'], 0), pick({ hiragana: true }, ['food'], 999), pick({ hiragana: true }, ['food'], 2.5),
      { ...good, seconds: 5 }, { ...good, scripts: null }, { ...good, scripts: { hiragana: 1 } }, { ...good, categories: {} }, { ...good, categories: [] }]) expect(wordRules.readSettings(bad)).toBeNull();
  });
});
