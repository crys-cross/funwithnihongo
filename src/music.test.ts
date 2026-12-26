import { expect, it } from 'vitest';
import { moodFor } from './games/flashcards/roundMusic.ts';
import { layersAt, tempo } from './music.ts';

it('adds a player at streaks of 3, 6 and 10', () => {
  expect(layersAt(0)).toEqual(['drums']);
  expect(layersAt(2)).toEqual(['drums']);
  expect(layersAt(3)).toEqual(['drums', 'bell']);
  expect(layersAt(6)).toEqual(['drums', 'bell', 'strings']);
  expect(layersAt(9)).toHaveLength(3);
  expect(layersAt(10)).toEqual(['drums', 'bell', 'strings', 'flute']);
  expect(layersAt(200)).toHaveLength(4);
});

it('speeds up for the last ten seconds', () => {
  const round = tempo({ at: 'round', streak: 0, closing: false });
  expect(tempo({ at: 'round', streak: 0, closing: true })).toBeGreaterThan(round);
  expect(tempo({ at: 'street', away: 0 })).toBeLessThan(round);
});

it('follows a round from lobby to results', () => {
  expect(moodFor('waiting', 0, false)).toEqual({ at: 'street', away: 0 });
  // The countdown drums and the finish tune play on their own.
  expect(moodFor('ready', 5, false)).toEqual({ at: 'rest' });
  expect(moodFor('playing', 5, true)).toEqual({ at: 'round', streak: 5, closing: true });
  expect(moodFor('over', 5, true)).toEqual({ at: 'rest' });
});
