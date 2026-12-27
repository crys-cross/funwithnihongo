import { expect, test } from 'vitest';
import { continuesReading, isCorrect } from '../../shared/answers.ts';
import { continuesMeaning, isMeaning } from '../../shared/words/words.ts';
import { continuesNumber, isNumber } from '../../shared/games/numbers.ts';
import { type Checks, Leftovers } from './leftovers.ts';

/** Types keys through a run of cards, the way AnswerBox does. Returns how many were cleared and what's left in the box. */
function type(cards: string[], keys: string, checks: Checks = { isCorrect, continues: continuesReading }, gap = 80) {
  const leftovers = new Leftovers(checks);
  let done = 0;
  let box = '';
  let now = 1000;
  for (const key of keys) {
    now += key === '_' ? 1000 : gap;
    const char = cards[done];
    if (key === '_' || !char) continue;
    box = leftovers.filter(char, box + key, now);
    if (checks.isCorrect(char, box)) { leftovers.answered(char, box, now); done += 1; box = ''; }
  }
  return [done, box];
}

test('the end of a plural never lands on the next word, however long the pause', () => {
  const leftovers = new Leftovers({ isCorrect: isMeaning, continues: continuesMeaning });
  leftovers.answered('food/りんご:hiragana', 'apple', 1000);
  expect(leftovers.filter('town/しんごう:hiragana', 's', 1080)).toBe('');
  expect(leftovers.filter('town/しんごう:hiragana', 't', 3000)).toBe('t');
});

test.each([
  ['the rest of a longer reading is dropped', ['食', 'か'], 'taberuka', [2, '']],
  ['so is a kunrei spelling', ['知', 'か'], 'siruka', [2, '']],
  ['and a macron', ['大', 'か'], 'ōkiika', [2, '']],
  ['nn for ん', ['ん', 'か'], 'nnka', [2, '']],
  ['n then na, typed fast', ['ん', 'な'], 'nna', [2, '']],
  ['n then nya, typed fast', ['ん', 'にゃ'], 'nnya', [2, '']],
  ['n then na, with a pause', ['ん', 'な'], 'n_na', [2, '']],
  ['ordinary fast typing', ['か', 'き', 'し'], 'kakishi', [3, '']],
  ['a wrong key stays in the box', ['食', 'か'], 'tax', [1, 'x']],
])('%s', (_name, cards, keys, result) => expect(type(cards, keys)).toEqual(result));

test.each([
  ['san then ni, typed fast', ['3', '2'], 'sanni', [2, '']],
  ['san then ni, with a pause', ['3', '2'], 'san_ni', [2, '']],
  ['sann then ichi, typed fast', ['3', '1'], 'sannichi', [2, '']],
  ['sann then ichi, with a pause', ['3', '1'], 'sann_ichi', [2, '']],
  ['sann then nana', ['3', '7'], 'sannnana', [2, '']],
  ['three numbers in a row', ['300', '12', '1000'], 'sanbyakujuunisen', [3, '']],
  ['digits for kanji', ['三百', '十二'], '30012', [2, '']],
  ['an extra zero stays, so the mistake shows', ['三十', '十二'], '300', [1, '0']],
])('numbers: %s', (_name, cards, keys, result) => expect(type(cards, keys, { isCorrect: isNumber, continues: continuesNumber })).toEqual(result));
