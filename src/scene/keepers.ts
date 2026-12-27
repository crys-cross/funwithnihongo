import type { GameId } from '../../shared/games/types.ts';

/** How much room each stall's cat takes, as shares of its full height. The page uses this to seat it without covering anything. */
export type Build = {
  /** From its middle to the furthest thing on each side: a tail, or what it holds. */
  left: number;
  right: number;
  /** When only its head shows. */
  headWide: number;
  headTall: number;
};

export const builds: Record<GameId, Build> = {
  flashcards: { left: 0.3, right: 0.49, headWide: 0.7, headTall: 0.6 },
  brush: { left: 0.34, right: 0.38, headWide: 0.68, headTall: 0.45 },
  words: { left: 0.52, right: 0.57, headWide: 1.04, headTall: 0.62 },
  numbers: { left: 0.56, right: 0.54, headWide: 1.06, headTall: 0.6 },
};
