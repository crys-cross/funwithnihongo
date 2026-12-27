import { brush } from '../../shared/games/brush.ts';
import { flashcards } from '../../shared/games/flashcards.ts';
import { numbers } from '../../shared/games/numbers.ts';
import type { GameId, Rules } from '../../shared/games/types.ts';
import { wordRules } from '../../shared/games/words.ts';
import { addPack, type Pack } from '../../shared/ink.ts';
import kana from '../../shared/strokes/kana.json' with { type: 'json' };
import n1 from '../../shared/strokes/n1.json' with { type: 'json' };
import n2 from '../../shared/strokes/n2.json' with { type: 'json' };
import n3 from '../../shared/strokes/n3.json' with { type: 'json' };
import n4 from '../../shared/strokes/n4.json' with { type: 'json' };
import n5 from '../../shared/strokes/n5.json' with { type: 'json' };

for (const pack of [kana, n5, n4, n3, n2, n1]) addPack(pack as unknown as Pack);

/** The games rooms can run. */
const games: Record<GameId, Rules> = { flashcards, brush, words: wordRules as unknown as Rules, numbers: numbers as unknown as Rules };

/** Looks up a game by an id from a message, which could be anything. */
export const rulesOf = (id: unknown): Rules | undefined => (typeof id === 'string' && Object.hasOwn(games, id) ? games[id as GameId] : undefined);
