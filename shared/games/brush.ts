import { buildDeck, deckSize, defaultSettings, readSettings, type Settings } from '../deck.ts';
import { judge, MOST_STROKES, PER_STROKE } from '../ink.ts';
import type { Rules } from './types.ts';

/** The same decks as the flashcards, answered with a drawing. */
export const brush: Rules<Settings> = {
  defaults: defaultSettings, readSettings, deckSize, buildDeck,
  isCorrect: (card, ink) => judge(card, ink) !== 'wrong',
  longest: MOST_STROKES * PER_STROKE,
};
