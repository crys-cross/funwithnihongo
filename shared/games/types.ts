export type GameId = 'flashcards' | 'brush' | 'words' | 'numbers';

export type BaseSettings = {
  /** Length of the whole round. null means no limit. */
  seconds: number | null;
};

/** Everything the client and the server must agree on about one game. A card is a string only its own game understands. */
export type Rules<S extends BaseSettings = BaseSettings> = {
  defaults: S;
  /** Rebuilds settings from untrusted input, or returns null if they can't start a round. */
  readSettings(input: unknown): S | null;
  deckSize(settings: S): number;
  /** One shuffled deck with no repeats. */
  buildDeck(settings: S, random?: () => number): string[];
  isCorrect(card: string, answer: string): boolean;
  /** The most characters an answer can have. */
  longest: number;
};
