import { describe, expect, it } from 'vitest';
import { builds } from '../scene/keepers.ts';
import type { Box } from './openSky.ts';
import { coveredBy, perchOn } from './perch.ts';

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });
type Layout = { view: Box; row: [left: number, right: number]; edge: number; avoid: Box[] };

// Measured on the real page.
const layouts: Record<string, Layout & { sits: boolean }> = {
  'phone': { view: box(0, 0, 390, 844), row: [274, 370], edge: 776, avoid: [box(30, 206, 361, 619), box(156, 692, 234, 736)], sits: true },
  'phone with a keyboard': { view: box(0, 0, 390, 460), row: [274, 370], edge: 392, avoid: [box(120, 120, 270, 308), box(156, 308, 234, 352)], sits: true },
  'small phone': { view: box(0, 0, 320, 568), row: [204, 300], edge: 500, avoid: [box(46, 132, 274, 416), box(121, 416, 199, 460)], sits: false },
  'phone on its side': { view: box(0, 0, 844, 390), row: [566, 694], edge: 322, avoid: [box(375, 120, 469, 238), box(383, 238, 461, 282)], sits: true },
  'tablet': { view: box(0, 0, 768, 1024), row: [528, 656], edge: 956, avoid: [box(211, 286, 557, 718), box(345, 872, 423, 916)], sits: true },
  'desktop': { view: box(0, 0, 1440, 900), row: [864, 992], edge: 832, avoid: [box(539, 275, 925, 665), box(681, 748, 759, 792)], sits: true },
  'small phone with a keyboard': { view: box(0, 0, 375, 330), row: [256, 355], edge: 262, avoid: [box(20, 72, 355, 102), box(126, 102, 249, 254), box(20, 102, 60, 165)], sits: true },
  'race on a small phone with a keyboard': { view: box(0, 0, 375, 330), row: [259, 355], edge: 262, avoid: [box(188, 72, 355, 96), box(256, 96, 347, 210), box(188, 130, 232, 184)], sits: false },
  'race on a phone': { view: box(0, 0, 390, 844), row: [274, 370], edge: 776, avoid: [box(154, 116, 320, 324), box(111, 398, 363, 712), box(20, 398, 104, 712)], sits: false },
  'race with a keyboard': { view: box(0, 0, 390, 460), row: [274, 370], edge: 392, avoid: [box(207, 102, 267, 178), box(181, 213, 293, 352), box(20, 213, 104, 352)], sits: true },
  'race on a desktop': { view: box(0, 0, 1440, 900), row: [864, 992], edge: 832, avoid: [box(245, 224, 590, 656), box(769, 224, 1114, 656), box(885, 750, 997, 795)], sits: true },
};

const everywhere = Object.entries(builds).flatMap(([cat, build]) => Object.entries(layouts).map(([name, layout]) => ({ cat, build, name, ...layout })));

describe.each(everywhere)('the $cat cat on a $name', ({ cat: id, build, view, row, edge, avoid, sits }) => {
  const seat = perchOn([
    box(row[0], view.top, row[1], edge),
    box(row[1] + 12, view.top, Math.min(row[1] + 140, view.right - 8), view.bottom),
  ], view, avoid, build)!;
  it('always has a place', () => {
    expect(seat).not.toBeNull();
    // The others are wider or taller, so they may peek where the calico sits.
    if (id === 'flashcards') expect(seat.rise === seat.size).toBe(sits);
    // Enough to see its eyes.
    expect(seat.rise / seat.size).toBeGreaterThanOrEqual(0.41);
  });
  it('covers nothing and stays on the page', () => {
    const cat = coveredBy(seat, build);
    for (const other of avoid) {
      const clear = cat.right <= other.left || cat.left >= other.right || cat.bottom <= other.top || cat.top >= other.bottom;
      expect(clear).toBe(true);
    }
    expect(cat.left).toBeGreaterThanOrEqual(view.left);
    expect(cat.right).toBeLessThanOrEqual(view.right);
    expect(cat.top).toBeGreaterThanOrEqual(view.top);
  });
});
