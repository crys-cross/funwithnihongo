import type { Mood } from '../../music.ts';

/** waiting: a lobby or a connection. ready: the countdown, or a pause. */
export type Stage = 'waiting' | 'ready' | 'playing' | 'over';

/** The countdown drums and the finish tune get silence around them, so they stand out. */
export function moodFor(stage: Stage, streak: number, closing: boolean): Mood {
  if (stage === 'waiting') return { at: 'street', away: 0 };
  if (stage === 'playing') return { at: 'round', streak, closing };
  return { at: 'rest' };
}
