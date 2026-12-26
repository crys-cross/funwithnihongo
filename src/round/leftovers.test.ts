import { expect, test } from 'vitest';
import { continuesReading, isCorrect } from '../../shared/answers.ts';
import { continuesMeaning, isMeaning } from '../../shared/words/words.ts';
import { Leftovers } from './leftovers.ts';

/** Types keys through a run of cards, the way AnswerBox does. Returns how many were cleared and what's left in the box. */
function type(cards: string[], keys: string, gap = 80) {
  const leftovers = new Leftovers({ isCorrect, continues: continuesReading });
  let done = 0;
  let box = '';
  let now = 1000;
  for (const key of keys) {
    now += key === '_' ? 1000 : gap;
    const char = cards[done];
    if (key === '_' || !char) continue;
    box = leftovers.filter(char, box + key, now);
    if (isCorrect(char, box)) { leftovers.answered(char, box, now); done += 1; box = ''; }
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
