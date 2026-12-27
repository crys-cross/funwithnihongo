import { EYE, LOOK_UP, REACH } from './sky.ts';

/** entry: stepped back for the title. street: facing a stall. sky: looking up, behind a game. */
export type View = 'entry' | 'street' | 'sky';

/** The front edge of a stall's roof, toward the player. */
export const STALL_FRONT = 0.85;
/** A roof and its lanterns, side to side. */
const STALL_WIDE = 4.7;
/** How far aside the player stands at the first stall, so the shrine steps show beside it. */
const ASIDE = 1.15;

/** Where the camera stands and looks. Wide screens are framed by height, so the stall clears the
 *  title and buttons. Narrow ones are framed by the stall's width. */
export function frame(view: View, aspect: number, stall: number) {
  const tall = aspect < 0.8;
  const entry = view === 'entry';
  const shown = tall
    ? entry
      ? { height: Math.max(5 / aspect, 9.6), aim: aspect > 0.56 ? 3.2 : 2.5 }
      : { height: STALL_WIDE / aspect, aim: 1.9 }
    : entry ? { height: 8, aim: 3.3 } : { height: 6.1, aim: 2.12 };
  const distance = STALL_FRONT + Math.max(shown.height, STALL_WIDE / aspect) / (REACH * 2);
  // Eases in with the screen's width, so turning a tablet doesn't jump.
  const aside = view === 'street' && stall === 0 ? ASIDE * Math.min(1, Math.max(0, (aspect - 1.1) / 0.4)) : 0;
  return { distance, aim: view === 'sky' ? EYE + LOOK_UP * distance : shown.aim, aside };
}
