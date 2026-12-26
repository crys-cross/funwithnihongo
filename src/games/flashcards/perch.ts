import type { Seat } from '../../scene/cues.ts';
import type { Box } from './openSky.ts';

/** Works out how big the stall cat can be on an edge without covering anything. All in page pixels. */

// Shares of the cat's full height.
const LEFT = 0.3;
const RIGHT = 0.49;
const HEAD_WIDE = 0.7;
const HEAD_TALL = 0.6;
/** The least that still shows its eyes. */
const EYES = 0.42;

const LARGEST = 150;
/** Shorter than this and it peeks instead of sitting. */
const SITS = 88;
const NARROWEST = 52;
const GAP = 4;

type Fit = Seat & { sits: boolean };

function fit(place: Box, view: Box, avoid: Box[]): Fit | null {
  const width = place.right - place.left;
  if (width < NARROWEST) return null;
  const above = avoid.filter((box) => box.right > place.left && box.left < place.right && box.top < place.bottom);
  const room = place.bottom - Math.max(view.top, ...above.map((box) => box.bottom)) - GAP;
  const whole = Math.min(room, width / (LEFT + RIGHT), LARGEST);
  if (whole >= SITS) return { x: place.right - whole * RIGHT, edge: place.bottom, size: whole, rise: whole, sits: true };
  if (room < NARROWEST * EYES) return null;
  const size = Math.min(width / HEAD_WIDE, room / EYES, LARGEST);
  return { x: place.right - (size * HEAD_WIDE) / 2, edge: place.bottom, size, rise: Math.min(room, size * HEAD_TALL), sits: false };
}

/** The first place where it can sit, or else the best one to peek from. Each place is a stretch of edge: its bottom. */
export function perchOn(places: Box[], view: Box, avoid: Box[]): Seat | null {
  const fits = places.flatMap((place) => {
    // Something may block only the left part, so also try what's right of it.
    const lefts = avoid.filter((box) => box.top < place.bottom && box.right > place.left && box.right < place.right).map((box) => box.right + GAP);
    return [place.left, ...lefts].map((left) => fit({ ...place, left }, view, avoid));
  }).filter((found) => found !== null);
  const best = fits.find((found) => found.sits) ?? fits.toSorted((a, b) => b.rise - a.rise)[0];
  if (!best) return null;
  const { sits: _, ...seat } = best;
  return seat;
}

/** The part of the page a seated cat covers. */
export function coveredBy({ x, edge, size, rise }: Seat): Box {
  const sits = rise === size;
  return { left: x - size * (sits ? LEFT : HEAD_WIDE / 2), right: x + size * (sits ? RIGHT : HEAD_WIDE / 2), top: edge - rise, bottom: edge };
}
