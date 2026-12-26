import { expect, test } from 'vitest';
import { categories, words } from '../../../shared/words/words.ts';
import { pulls, read } from './crayon.ts';

const drawings = Object.fromEntries(await Promise.all(categories.map(async (category) =>
  [category, ((await import(`./pictures/${category}.ts`)) as { default: Record<string, string> }).default] as const)));

test('every word has a drawing, and every drawing has a word', () => {
  for (const category of categories) {
    expect(Object.keys(drawings[category]!).toSorted()).toEqual(words.filter((w) => w.category === category).map((w) => w.reading).toSorted());
  }
});

// Ground and sky may run a little off the edge.
test('every drawing can be read, stays on its sheet, and is its own', () => {
  const all = Object.values(drawings).flatMap((set) => Object.entries(set));
  for (const [reading, picture] of all) {
    const points = read(picture).flatMap((shape) => shape.points).flat();
    expect([reading, Math.min(...points) >= -12, Math.max(...points) <= 112]).toEqual([reading, true, true]);
  }
  expect(new Set(all.map(([, picture]) => picture)).size).toBe(all.length);
});

test('a drawing comes out the same every time', () => {
  const { りんご: apple } = drawings.food!;
  expect(pulls(apple!)).toEqual(pulls(apple!));
});

test('mistakes in a drawing are caught', () => {
  for (const bad of ['C red 50 50', 'C nope 50 50 10', 'X red 1 2 3', 'P red 1 2 3 4', 'l red 1 2 x 4', 'C red*0 50 50 10']) expect(() => read(bad)).toThrow();
});
