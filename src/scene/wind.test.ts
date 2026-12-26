import { expect, it } from 'vitest';
import { blowing, gustAt } from './wind.ts';

const times = Array.from({ length: 12_000 }, (_, i) => i / 20);

it('stays between nothing and full strength', () => {
  for (const time of times) for (const x of [-14, 0, 16.2, 30]) {
    const force = blowing(gustAt(time), x);
    expect(force).toBeGreaterThanOrEqual(0);
    expect(force).toBeLessThanOrEqual(1);
  }
});
it('never jumps', () => {
  for (const x of [-14, 0, 16.2, 30]) {
    let before = blowing(gustAt(0), x);
    for (const time of times) {
      const force = blowing(gustAt(time), x);
      expect(Math.abs(force - before)).toBeLessThan(0.15);
      before = force;
    }
  }
});
it('blows about four times a minute, and is calm in between', () => {
  const calm = times.filter((time) => blowing(gustAt(time), 0) < 0.05).length / times.length;
  expect(calm).toBeGreaterThan(0.85);
  expect(calm).toBeLessThan(0.98);
});
