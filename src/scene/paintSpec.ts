/** What `npm run paint` paints and where it goes in the scene. The painter and the site both read this, so they can't disagree. */
export type Tier = 'desktop' | 'phone';
export type LayerName = 'clouds' | 'hill' | 'houses' | 'shrine' | 'stone' | 'stall' | 'people';
type Size = readonly [width: number, height: number];

export const layers: Record<LayerName, Record<Tier, Size>> = {
  clouds: { desktop: [2048, 1024], phone: [1536, 1024] },
  hill: { desktop: [2048, 1024], phone: [1024, 512] },
  houses: { desktop: [2048, 1024], phone: [1152, 576] },
  shrine: { desktop: [1280, 1280], phone: [768, 768] },
  stone: { desktop: [1536, 1536], phone: [1024, 1024] },
  stall: { desktop: [2048, 1536], phone: [1280, 960] },
  people: { desktop: [1024, 576], phone: [768, 432] },
};
export const layerNames = Object.keys(layers) as LayerName[];

/** The most all of one tier's images may weigh together, in bytes. */
export const budget: Record<Tier, number> = { desktop: 3_000_000, phone: 1_500_000 };

/** From one stall to the next, in street units. Houses and paving repeat to match. */
export const BAY = 6.9;

/** The part of the sky one cloud image covers, in degrees. It repeats sideways. */
export const cloudSpan = { wide: 60, low: -2, high: 43 };

/** The painted plane behind the opening between the first two stalls. */
export const shrinePlane = { x: BAY / 2, z: -6.4, wide: 8, tall: 8, eye: [BAY / 2, 1.75, 10.8] as const };
/** Two houses side by side, then the pair repeats. */
export const housePlane = { z: -5.6, wide: BAY * 2, tall: BAY };
export const stoneSpan = BAY * 2;

/** A piece of a shared image, in pixels of the desktop size, and how big it is in the street. */
export type Island = { x: number; y: number; w: number; h: number; wide: number; tall: number };
const island = (x: number, y: number, wide: number, tall: number, scale: number): Island => ({ x, y, w: Math.round(wide * scale), h: Math.round(tall * scale), wide, tall });

const FINE = 200;
export const stallIslands = {
  roof: island(8, 8, 4.25, 2.02, FINE),
  valance: island(8, 428, 4.25, 0.3, FINE),
  front: island(8, 504, 3.76, 1.04, FINE),
  top: island(8, 728, 3.84, 0.74, FINE),
  goods: island(8, 892, 3.5, 0.5, FINE),
  board: island(8, 1008, 2.6, 1.04, FINE),
  shutter: island(8, 1232, 3.5, 1.46, FINE),
  shelf0: island(874, 8, 3.5, 1.5, FINE),
  shelf1: island(874, 324, 3.5, 1.5, FINE),
  shelf2: island(874, 640, 3.5, 1.5, FINE),
  shelf3: island(874, 956, 3.5, 1.5, FINE),
  side: island(1592, 8, 1.7, 2.5, FINE),
  post: island(1948, 8, 0.2, 2.75, FINE),
};
export const hillIslands = {
  /** Two rows of trees that repeat sideways. The gap between them keeps one from showing along the other's edge when it's shrunk. */
  far: { x: 0, y: 0, w: 1536, h: 496, wide: 33, tall: 10.656 },
  near: { x: 0, y: 528, w: 1536, h: 496, wide: 33, tall: 10.656 },
  pagoda: { x: 1552, y: 8, w: 480, h: 1008, wide: 7.6, tall: 15.96 },
};
/** People stand in a grid: walkers seen from the side on top, people seen from behind below. */
export const crowd = { columns: 8, rows: 2, walkers: 6, backs: 5 };

/** The part of an image an island fills, from 0 to 1, with v going up. Half a pixel in, so neighbors never leak. */
export function uvOf({ x, y, w, h }: Island, layer: LayerName) {
  const [W, H] = layers[layer].desktop;
  return { u0: (x + 0.5) / W, u1: (x + w - 0.5) / W, v0: 1 - (y + h - 0.5) / H, v1: 1 - (y + 0.5) / H };
}

/** Width and height from a WebP file's first bytes, or null if it isn't one. */
export function webpSize(file: Uint8Array): Size | null {
  const text = (from: number) => String.fromCharCode(...file.subarray(from, from + 4));
  if (file.length < 30 || text(0) !== 'RIFF' || text(8) !== 'WEBP') return null;
  const at = (i: number) => file[i]!;
  if (text(12) === 'VP8X') return [1 + at(24) + (at(25) << 8) + (at(26) << 16), 1 + at(27) + (at(28) << 8) + (at(29) << 16)];
  if (text(12) === 'VP8L') return [1 + at(21) + ((at(22) & 0x3f) << 8), 1 + (at(22) >> 6) + (at(23) << 2) + ((at(24) & 0x0f) << 10)];
  return [(at(26) + (at(27) << 8)) & 0x3fff, (at(28) + (at(29) << 8)) & 0x3fff];
}
