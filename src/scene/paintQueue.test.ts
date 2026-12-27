import { describe, expect, it, vi } from 'vitest';
import { isPhone, nextLayer, paintQueue, shownAfter, tierFor } from './paintQueue.ts';
import { type LayerName, layerNames } from './paintSpec.ts';

const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });

describe('loading the painted layers', () => {
  it('gives phones the small images, and everything else the large ones', () => {
    expect(tierFor(390, 8192)).toBe('phone');
    expect(tierFor(768, 8192)).toBe('desktop');
    expect(tierFor(900, 1024)).toBe('phone');
  });
  it('starts with the stall, and loads only the sky during a game', () => {
    expect(nextLayer(new Set(), false)).toBe('stall');
    expect(nextLayer(new Set(), true)).toBe('clouds');
    expect(nextLayer(new Set<LayerName>(['clouds']), true)).toBeUndefined();
    expect(nextLayer(new Set(layerNames), false)).toBeUndefined();
  });
  it('loads one at a time, and every layer once', async () => {
    let open = 0;
    let most = 0;
    const show = vi.fn();
    const queue = paintQueue({ load: async (name) => { most = Math.max(most, ++open); await Promise.resolve(); open--; return name; }, show, drop: vi.fn() });
    queue.go(false);
    queue.go(false);
    await settle();
    expect(most).toBe(1);
    expect(show.mock.calls.map(([name]) => name as string).toSorted()).toEqual([...layerNames].toSorted());
  });
  it('waits during a game, then carries on', async () => {
    const show = vi.fn();
    const queue = paintQueue({ load: async (name) => name, show, drop: vi.fn() });
    queue.go(true);
    await settle();
    expect(show).toHaveBeenCalledTimes(1);
    queue.go(false);
    await settle();
    expect(show).toHaveBeenCalledTimes(layerNames.length);
  });
  it('drops what the street was loading when a game opens, and picks it up again after', async () => {
    const show = vi.fn();
    const asked: string[] = [];
    // The houses never arrive until the player is back.
    let stalled = true;
    const queue = paintQueue<string>({ load: (name) => { asked.push(name); return name === 'houses' && stalled ? new Promise(() => {}) : Promise.resolve(name); }, show, drop: vi.fn() });
    queue.go(false);
    await settle();
    expect(show.mock.calls.map(([name]) => name as string)).toEqual(['stall']);
    queue.go(true);
    await settle();
    expect(show.mock.calls.map(([name]) => name as string)).toEqual(['stall', 'clouds']);
    stalled = false;
    queue.go(false);
    await settle();
    expect(show).toHaveBeenCalledTimes(layerNames.length);
    expect(asked.filter((name) => name === 'houses')).toHaveLength(2);
  });
  it('stops waiting for an image that takes too long', async () => {
    vi.useFakeTimers();
    try {
      const show = vi.fn();
      const queue = paintQueue<string>({ load: (name) => (name === 'stall' ? new Promise(() => {}) : Promise.resolve(name)), show, drop: vi.fn() });
      queue.go(false);
      await vi.advanceTimersByTimeAsync(31_000);
      expect(show).toHaveBeenCalledTimes(layerNames.length - 1);
    } finally {
      vi.useRealTimers();
    }
  });
  it('carries on if the graphics card refuses an image, and tries it again later', async () => {
    let refuse = true;
    const show = vi.fn((name: string) => { if (name === 'stone' && refuse) throw new Error('out of memory'); });
    const queue = paintQueue<string>({ load: async (name) => name, show, drop: vi.fn() });
    queue.go(false);
    await settle();
    expect(show).toHaveBeenCalledTimes(layerNames.length);
    refuse = false;
    queue.go(false);
    await settle();
    expect(show).toHaveBeenCalledTimes(layerNames.length + 1);
  });
  it('puts a frame between images', async () => {
    const rest = vi.fn(async () => {});
    paintQueue<string>({ load: async (name) => name, show: vi.fn(), drop: vi.fn(), rest }).go(false);
    await settle();
    expect(rest).toHaveBeenCalledTimes(layerNames.length);
  });
  it('fades in, or shows at once with animation off', () => {
    expect(shownAfter(0, 0.016, true)).toBe(1);
    expect(shownAfter(0, 0.016, false)).toBeLessThan(0.1);
    let shown = 0;
    for (let i = 0; i < 20; i++) shown = shownAfter(shown, 0.016, false);
    // Then it stays there, so nothing keeps drawing.
    expect(shown).toBe(1);
    expect(shownAfter(shown, 0.016, false)).toBe(1);
  });
  it('knows a phone whichever way it’s held', () => {
    expect([isPhone(390), isPhone(768)]).toEqual([true, false]);
  });
  it('skips a layer that fails', async () => {
    const show = vi.fn();
    const queue = paintQueue({ load: async (name) => { if (name === 'stall') throw new Error('offline'); return name === 'houses' ? undefined : name; }, show, drop: vi.fn() });
    queue.go(false);
    await settle();
    expect(show).toHaveBeenCalledTimes(layerNames.length - 2);
  });
  it('frees an image that arrives too late', async () => {
    const show = vi.fn();
    const drop = vi.fn();
    let arrive: (image: string) => void = () => {};
    const queue = paintQueue<string>({ load: () => new Promise((resolve) => { arrive = resolve; }), show, drop });
    queue.go(false);
    queue.stop();
    arrive('late');
    await settle();
    expect(show).not.toHaveBeenCalled();
    expect(drop).toHaveBeenCalledExactlyOnceWith('late');
  });
});
