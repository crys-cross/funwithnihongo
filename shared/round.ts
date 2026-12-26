import { isCorrect } from './answers.ts';

/** Where one player is in the deck. */
export type Progress = {
  index: number;
  /** Cards answered without help. */
  score: number;
  /** Whether the current card's answer has been shown. */
  helped: boolean;
};

export type Action = { kind: 'answer'; index: number; text: string } | { kind: 'help'; index: number };

export const start: Progress = { index: 0, score: 0, helped: false };
export const COUNTDOWN_MS = 3000;

/** The one rule for moving through a deck, used by solo, the coop client and the server. */
export function advance(progress: Progress, deck: string[], action: Action): Progress {
  const char = deck[progress.index];
  if (char === undefined || action.index !== progress.index) return progress;
  if (action.kind === 'help') return progress.helped ? progress : { ...progress, helped: true };
  if (!isCorrect(char, action.text)) return progress;
  return { index: progress.index + 1, score: progress.score + (progress.helped ? 0 : 1), helped: false };
}
