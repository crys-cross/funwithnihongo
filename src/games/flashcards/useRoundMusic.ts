import { useEffect } from 'react';
import { setMood, STREET } from '../../sound.ts';
import { moodFor, type Stage } from './roundMusic.ts';

/** Keeps the music in step with a round. Leaving goes back to the street's tune. */
export function useRoundMusic(stage: Stage, streak: number, closing: boolean) {
  useEffect(() => { setMood(moodFor(stage, streak, closing)); }, [stage, streak, closing]);
  useEffect(() => () => setMood(STREET), []);
}
