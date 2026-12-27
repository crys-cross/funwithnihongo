import { type ComponentType, createContext, useContext } from 'react';
import type { Spot } from '../scene/cues.ts';
import type { BaseSettings, GameId, Rules } from '../../shared/games/types.ts';

export type InputProps = { card: string | undefined; ready: boolean; helped: boolean; onCorrect: (answer: string) => void;
  /** The player typed or drew something, right or wrong. */
  onActivity: () => void;
};

/** What one game adds to a round. Everything else in this folder is the same for all of them. */
export type Kit<S extends BaseSettings = BaseSettings, D = unknown> = {
  id: GameId;
  rules: Rules<S>;
  /** The big thing on the card. It's also what flies away after a right answer. */
  Face: ComponentType<{ card: string }>;
  /** The small print under it: what kind of card it is, or its answer once that's shown. */
  Note: ComponentType<{ card: string; answer: boolean }>;
  Input: ComponentType<InputProps>;
  /** The card just answered, on one line. */
  Said: ComponentType<{ card: string }>;
  /** Whether that line may need two rows in this deck. */
  wordy(deck: string[]): boolean;
  /** The shortest form of a card's answer. */
  answer(card: string): string;
  /** One card in the list of those looked up. */
  Reviewed: ComponentType<{ card: string }>;
  /** Fetches what a round needs before its clock starts. A race passes null, and gets everything the game could need. */
  prepare?(settings: S | null): Promise<void>;
  /** True if all of that is already here, so a round can start at once. */
  prepared?(settings: S | null): boolean;
  /** Whether a right answer was written in the wrong order. Those cards are listed at the end. */
  outOfOrder?(card: string, answer: string): boolean;
  /** The shape of the firework for the answer just given: sparks from -1 to 1, up being positive. */
  sparks?(): Spot[];
  /** The colors for a right answer's firework. In a race the first one gives way to the player's own. */
  colors?(card: string): [main: string, heart: string] | undefined;
  /** The game's own part of the settings. A draft holds what's in the boxes, valid or not. */
  options: {
    toDraft(settings: S): D;
    toSettings(draft: D, seconds: number | null): S;
    Fields: ComponentType<{ draft: D; settings: S; change: (update: (draft: D) => D) => void }>;
    /** What to do when nothing is chosen, or null. */
    nothing(settings: S): string | null;
  };
};

// Each game's kit is only ever used with its own settings, so the shared code can treat them all alike.
export const KitContext = createContext<Kit | null>(null);
export const useKit = () => useContext(KitContext)!;
