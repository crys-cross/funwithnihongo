import { expect, it } from 'vitest';
import { fortuneFor } from './fortune.ts';

const after = (score: number, lookedUp: number, helped = false) => ({ index: score + lookedUp, score, helped });

it('gives 大吉 for ten cards or a cleared deck, with nothing looked up', () => {
  expect(fortuneFor(after(10, 0), 46)).toBe('great');
  expect(fortuneFor(after(9, 0), 46)).toBe('good');
  expect(fortuneFor(after(3, 0), 3)).toBe('great');
  expect(fortuneFor(after(45, 1), 46)).toBe('good');
});
it('counts the card on screen if its answer was shown', () => {
  expect(fortuneFor(after(12, 0, true), 46)).toBe('good');
  expect(fortuneFor(after(0, 0, true), 46)).toBe('later');
});
it('gives 吉 for at least half without help', () => {
  expect(fortuneFor(after(5, 5), 46)).toBe('good');
  expect(fortuneFor(after(5, 6), 46)).toBe('later');
  expect(fortuneFor(after(5, 5, true), 46)).toBe('later');
});
it('gives 末吉 when nothing was answered', () => {
  expect(fortuneFor(after(0, 0), 46)).toBe('later');
  expect(fortuneFor(after(0, 4), 4)).toBe('later');
});
