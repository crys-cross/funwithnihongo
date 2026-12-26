import { expect, test } from 'vitest';
import { defaultSettings, type Level, pool } from '../../../shared/deck.ts';
import { hiragana, katakana } from '../../../shared/kana.ts';
import { promptOf } from './prompt.ts';

const same = (cards: string[]) => {
  const seen = Map.groupBy(cards, (card) => JSON.stringify(promptOf(card)));
  return [...seen.values()].filter((list) => list.length > 1).map((list) => list.join(''));
};
const kanji = (level: Level) => pool({ ...defaultSettings, kanji: { on: true, count: null, level } }, 'kanji');

test('no two cards in a deck ask for the same thing', () => {
  expect(same([...hiragana.all, ...katakana.all])).toEqual([]);
  for (const level of [5, 4, 3, 2, 1] as Level[]) expect(same(kanji(level))).toEqual([]);
});

test('kana show how they sound, and kanji what they mean', () => {
  expect(promptOf('か')).toEqual({ title: 'ka', readings: '', script: 'hiragana' });
  expect(promptOf('ヂ').title).toBe('ji (di)');
  expect(promptOf('日').title).toMatch(/day/i);
  expect(promptOf('日').readings).toContain('ひ');
});

test('a prompt never gives the character away', () => {
  expect([5, 4, 3, 2, 1].flatMap((level) => kanji(level as Level)).filter((card) => JSON.stringify(promptOf(card)).includes(card))).toEqual([]);
});
