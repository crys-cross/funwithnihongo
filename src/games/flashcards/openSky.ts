import type { Spot } from '../../scene/cues.ts';

/** Finds the sky a player can see: the part the card and the text don't cover. All in page pixels. */
export type Box = { left: number; top: number; right: number; bottom: number };

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
/** Narrower than this beside the card, and a firework looks better above it. */
const STRIP = 88;

/** A firework beside the card on the given side, or above it when the card fills the width. */
export function burstSpot(card: Box, view: Box, side: -1 | 1, random: () => number = Math.random): { at: Spot; radius: number } {
  const room = { [-1]: card.left - view.left, [1]: view.right - card.right } as Record<-1 | 1, number>;
  const where = room[side] >= STRIP || room[side] >= room[side === 1 ? -1 : 1] ? side : side === 1 ? -1 : 1;
  const strip = room[where];
  if (strip >= STRIP) {
    const radius = clamp(strip * 0.62, 64, (view.bottom - view.top) * 0.2);
    const out = clamp(radius * (1.05 + random() * 0.5), strip / 2, strip - radius * 0.5);
    return {
      at: { x: where < 0 ? card.left - out : card.right + out, y: card.top + (card.bottom - card.top) * (0.05 + random() * 0.45) },
      radius,
    };
  }
  const radius = clamp((card.top - view.top) * 0.55, 64, 120);
  return {
    at: {
      x: view.left + (view.right - view.left) * (0.5 + side * (0.16 + random() * 0.16)),
      y: clamp(card.top - radius * (0.45 + random() * 0.25), view.top + radius * 0.5, card.top - 8),
    },
    radius,
  };
}

const inside = ({ x, y }: Spot, box: Box, margin: number) =>
  x > box.left - margin && x < box.right + margin && y > box.top - margin && y < box.bottom + margin;

/** Evenly scattered places for sky lanterns, clear of the card and the text. `first` carries on from the last string. */
export function restingSpots(count: number, first: number, area: Box, avoid: Box[]): Spot[] {
  const spots: Spot[] = [];
  const width = area.right - area.left;
  const height = area.bottom - area.top;
  for (let n = first * 7 + 1; spots.length < count; n++) {
    // The R2 sequence: scattered, but never clumped.
    const spot = {
      x: area.left + width * (0.04 + 0.92 * ((n * 0.7548776662) % 1)),
      y: area.top + height * (0.05 + 0.85 * ((n * 0.5698402911) % 1)),
    };
    const lastChance = n > first * 7 + count * 12;
    if (lastChance || !avoid.some((box) => inside(spot, box, 14))) spots.push(spot);
  }
  return spots;
}
