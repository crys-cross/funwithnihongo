import { toggleMusic, useMusic } from '../sound.ts';
import { Toggle } from './Toggle.tsx';
import { toggleMotion, useMotion } from './useMotion.ts';

/** The settings for the whole site. Each is on until the player turns it off, and is remembered. */
export function Comforts() {
  return (
    <>
      <Toggle name="Animation" on={useMotion()} onToggle={toggleMotion} />
      <Toggle name="Music" on={useMusic()} onToggle={toggleMusic} />
    </>
  );
}
