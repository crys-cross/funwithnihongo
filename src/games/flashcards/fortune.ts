import type { Progress } from '../../../shared/round.ts';
import type { Luck } from '../../scene/cues.ts';

/** Every round ends in luck. There is no bad fortune, only luck that's still on its way. */
export function fortuneFor({ index, score, helped }: Progress, total: number): Luck {
  const lookedUp = index - score + (helped ? 1 : 0);
  if (lookedUp === 0 && score > 0 && (score >= 10 || index >= total)) return 'great';
  return score > 0 && score >= lookedUp ? 'good' : 'later';
}

export const fortunes: Record<Luck, { name: string; reading: string; english: string; line: string }> = {
  great: { name: '大吉', reading: 'だいきち', english: 'Great luck', line: 'You didn’t look up a single card.' },
  good: { name: '吉', reading: 'きち', english: 'Good luck', line: 'The characters are starting to stick.' },
  later: { name: '末吉', reading: 'すえきち', english: 'Luck on its way', line: 'Every look helps. Try them again.' },
};
