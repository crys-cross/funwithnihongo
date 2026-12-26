import { describe, expect, it } from 'vitest';
import { sizeOf, strings } from './lanternString.ts';
import { type Box, burstSpot, restingSpots } from './openSky.ts';

describe('lantern strings', () => {
  it('starts empty and lights one lantern per card', () => {
    expect(strings(0, 46)).toEqual({ filled: 0, lit: 0, size: 10 });
    expect(strings(9, 46)).toEqual({ filled: 0, lit: 9, size: 10 });
  });
  it('sends a full string off and hangs a new one', () => {
    expect(strings(10, 46)).toEqual({ filled: 1, lit: 0, size: 10 });
    expect(strings(11, 46)).toEqual({ filled: 1, lit: 1, size: 10 });
  });
  it('makes the last string only as long as it needs to be', () => {
    expect(strings(40, 46)).toEqual({ filled: 4, lit: 0, size: 6 });
    expect(strings(45, 46)).toEqual({ filled: 4, lit: 5, size: 6 });
    expect(strings(46, 46)).toEqual({ filled: 5, lit: 0, size: 0 });
  });
  it('handles decks of exactly ten, and fewer', () => {
    expect(strings(10, 10)).toEqual({ filled: 1, lit: 0, size: 0 });
    expect(strings(3, 3)).toEqual({ filled: 1, lit: 0, size: 0 });
    expect(sizeOf(0, 3)).toBe(3);
  });
});

const screens: [name: string, view: Box, card: Box][] = [
  ['desktop', { left: 0, top: 0, right: 1440, bottom: 900 }, { left: 547, top: 220, right: 893, bottom: 652 }],
  ['tablet', { left: 0, top: 0, right: 768, bottom: 1024 }, { left: 211, top: 250, right: 557, bottom: 682 }],
  ['phone', { left: 0, top: 0, right: 390, bottom: 844 }, { left: 30, top: 202, right: 360, bottom: 615 }],
  ['phone with a keyboard', { left: 0, top: 0, right: 390, bottom: 460 }, { left: 124, top: 128, right: 266, bottom: 306 }],
  ['one side of a race', { left: 0, top: 0, right: 1440, bottom: 900 }, { left: 800, top: 200, right: 1100, bottom: 575 }],
];

describe.each(screens)('open sky on a %s', (_name, view, card) => {
  const covered = (at: { x: number; y: number }) => at.x > card.left && at.x < card.right && at.y > card.top && at.y < card.bottom;
  it('opens fireworks where they can be seen', () => {
    for (const side of [-1, 1] as const) {
      for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
        const { at, radius } = burstSpot(card, view, side, () => roll);
        expect(covered(at)).toBe(false);
        expect(at.x).toBeGreaterThan(view.left);
        expect(at.x).toBeLessThan(view.right);
        expect(at.y).toBeGreaterThan(view.top);
        expect(at.y).toBeLessThan(view.bottom);
        expect(radius).toBeGreaterThanOrEqual(60);
      }
    }
  });
  it('rests lanterns clear of the card', () => {
    for (const first of [0, 10, 40]) {
      const spots = restingSpots(10, first, view, [card]);
      expect(spots).toHaveLength(10);
      expect(spots.filter(covered)).toEqual([]);
    }
  });
});

it('still finds places when there is no free sky', () => {
  const view = { left: 0, top: 0, right: 100, bottom: 100 };
  expect(restingSpots(10, 0, view, [view])).toHaveLength(10);
});
