import type { Rules } from './games/types.ts';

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
export function advance(progress: Progress, deck: string[], action: Action, rules: Pick<Rules, 'isCorrect'>): Progress {
  const card = deck[progress.index];
  if (card === undefined || action.index !== progress.index) return progress;
  if (action.kind === 'help') return progress.helped ? progress : { ...progress, helped: true };
  if (!rules.isCorrect(card, action.text)) return progress;
  return { index: progress.index + 1, score: progress.score + (progress.helped ? 0 : 1), helped: false };
}
