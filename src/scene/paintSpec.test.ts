import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { budget, crowd, hillIslands, type Island, type LayerName, layerNames, layers, stallIslands, type Tier, uvOf, webpSize } from './paintSpec.ts';

const folder = (tier: Tier) => join(import.meta.dirname, 'paint', tier);

describe.each(['desktop', 'phone'] as const)('painted images for %s', (tier) => {
  it('are all there, and nothing else is', () => {
    expect(readdirSync(folder(tier)).toSorted()).toEqual(layerNames.map((name) => `${name}.webp`).toSorted());
  });
  it.each(layerNames)('%s has the size the scene expects', (name) => {
    expect(webpSize(readFileSync(join(folder(tier), `${name}.webp`)))).toEqual(layers[name][tier]);
  });
  it('stay within the download limit', () => {
    const total = layerNames.reduce((sum, name) => sum + readFileSync(join(folder(tier), `${name}.webp`)).length, 0);
    expect(total).toBeLessThanOrEqual(budget[tier]);
  });
});

describe.each([['stall', stallIslands], ['hill', hillIslands]] as [LayerName, Record<string, Island>][])('pieces of the %s image', (layer, islands) => {
  const list = Object.entries(islands);
  it.each(list)('%s fits inside, and keeps its shape', (_name, piece) => {
    const [w, h] = layers[layer].desktop;
    expect(piece.x + piece.w).toBeLessThanOrEqual(w);
    expect(piece.y + piece.h).toBeLessThanOrEqual(h);
    expect(piece.w / piece.h).toBeCloseTo(piece.wide / piece.tall, 1);
    const { u0, u1, v0, v1 } = uvOf(piece, layer);
    expect([u0 >= 0, u1 <= 1, v0 >= 0, v1 <= 1, u0 < u1, v0 < v1]).not.toContain(false);
  });
  it('never touch, so none leaks into another when it’s shrunk', () => {
    for (const [name, a] of list) for (const [other, b] of list) {
      if (name === other) continue;
      const gap = 8;
      const apart = a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y;
      expect(apart, `${name} and ${other}`).toBe(true);
    }
  });
});

it('has room for everyone in the crowd', () => {
  expect(Math.max(crowd.walkers, crowd.backs)).toBeLessThanOrEqual(crowd.columns);
});
it('knows what isn’t a WebP', () => {
  expect(webpSize(new Uint8Array(40))).toBeNull();
});
