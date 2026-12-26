/** One-way messages from the games to the 3D scene, so games don't need to know how it's drawn. */
export type Tint = 'persimmon' | 'current' | 'lamp';
/** A place on the page, in pixels. */
export type Spot = { x: number; y: number };

/** Something the stall keeper may react to. Which reaction is up to the keeper. */
export type Moment = 'right' | 'wrong' | 'help' | 'rival';
/** How a round went, from best to least. There is no bad one. */
export type Luck = 'great' | 'good' | 'later';

export type Cue =
  /** One right answer: a firework that opens here. `sparks` gives it a shape of its own, from -1 to 1 with up being positive. `colors` replaces the usual ones. */
  | { kind: 'burst'; at: Spot; radius: number; tint: Tint; sparks?: Spot[]; colors?: [main: string, heart: string] }
  /** A full lantern string floats off the page and into the sky. `size` is a lantern's width. */
  | { kind: 'release'; from: Spot[]; to: Spot[]; size: number; tint: Tint }
  /** The page changed. Sky lanterns, or just the ones in this color, drift to these places, clear of the card and the words. The first few are as well spread as all of them. */
  | { kind: 'scatter'; to: Spot[]; tint?: Tint }
  | { kind: 'moment'; what: Moment }
  /** The last ten seconds have started, or they're over. */
  | { kind: 'closing'; on: boolean }
  /** The keeper's seat changed. Read it from `seating`. */
  | { kind: 'seat' }
  /** The round is over. A character opens here, then the volley. */
  | { kind: 'finale'; at: Spot; radius: number; tint: Tint }
  /** The player moved on, so the sky empties. */
  | { kind: 'clear' };

const listeners = new Set<(cue: Cue) => void>();
export const cue = (message: Cue) => listeners.forEach((listener) => listener(message));
export const onCue = (listener: (cue: Cue) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** An edge on the page where the stall keeper can be, in pixels. */
export type Seat = {
  /** The middle of the keeper. */
  x: number;
  edge: number;
  /** Its full height, and how much of that shows above the edge. Less than all of it means it's peeking. */
  size: number;
  rise: number;
  /** Set on the results, and kept for as long as they're up. */
  luck?: Luck;
};

/** Unlike the messages above, a seat lasts, so the scene can read it at any time. No seat means there's no room, so the keeper hides. */
export const seating: { by: object | null; seat: Seat | null } = { by: null, seat: null };

/** Each screen claims its own seat. Leaving gives up only that one, never the next screen's. */
export function claimSeat() {
  const me = {};
  let left = false;
  return {
    move(seat: Seat | null) {
      if (left) return;
      seating.by = me;
      seating.seat = seat;
      cue({ kind: 'seat' });
    },
    leave() {
      left = true;
      if (seating.by !== me) return;
      seating.by = seating.seat = null;
      cue({ kind: 'seat' });
    },
  };
}
