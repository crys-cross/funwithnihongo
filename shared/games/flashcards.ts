import { isCorrect } from '../answers.ts';
import { buildDeck, deckSize, defaultSettings, readSettings, type Settings } from '../deck.ts';
import type { Rules } from './types.ts';

export const flashcards: Rules<Settings> = { defaults: defaultSettings, readSettings, deckSize, buildDeck, isCorrect, longest: 64 };
