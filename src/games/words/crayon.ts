/**
 * Draws pictures as if in crayon. A picture is text, one shape per line, on a sheet that runs from 0 to 100 both ways:
 *
 *   C red 50 50 20          a circle: middle, radius
 *   E red 50 50 30 20 45    an ellipse: middle, two radii, and a turn in degrees if it needs one
 *   R red 10 10 30 20       a box: corner, width, height
 *   P red 10 10 50 90 90 10 straight sides through these points
 *   B red 10 10 50 90 90 10 a blob: a smooth shape through these points
 *
 * Capitals are colored in. Small letters are only outlined. Two more are always lines:
 *
 *   l red 10 10 50 90       straight from point to point
 *   s red 10 10 50 90 90 10 a smooth line through them
 *   d red 10 10 50 90       a dot at each
 *
 * "red/blk" colors in red with a black outline, and "red*2" makes lines twice as thick.
 */
export const COLORS = ['red', 'org', 'yel', 'grn', 'lim', 'blu', 'sky', 'pur', 'pnk', 'brn', 'tan', 'gry', 'blk', 'wht'] as const;
export type Crayon = (typeof COLORS)[number];
type Point = [x: number, y: number];
export type Shape = { closed: boolean; filled: boolean; points: Point[]; fill: Crayon; line: Crayon; thick: number };

/** A smooth curve through points. */
function curve(points: Point[], closed: boolean): Point[] {
  const n = points.length;
  const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.min(n - 1, Math.max(0, i))]!);
  const out: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const mix = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([mix(0), mix(1)]);
    }
  }
  if (!closed) out.push(points[n - 1]!);
  return out;
}

function round(x: number, y: number, rx: number, ry: number, turn = 0): Point[] {
  const steps = Math.max(10, Math.round((rx + ry) * 0.9));
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return Array.from({ length: steps }, (_, i): Point => {
    const a = (i / steps) * Math.PI * 2 - 1;
    const [px, py] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return [x + px * cos - py * sin, y + px * sin + py * cos];
  });
}

const cache = new Map<string, Shape[]>();
/** Reads a picture. Throws on a mistake, which the tests look for in every one. */
export function read(picture: string): Shape[] {
  let shapes = cache.get(picture);
  if (shapes) return shapes;
  shapes = picture.split('\n').map((line) => line.trim()).filter(Boolean).flatMap((line): Shape[] => {
    const [kind = '', paint = '', ...rest] = line.split(/\s+/);
    const [colors = '', thick = '1'] = paint.split('*');
    // White on its own would vanish into the paper, so it gets a grey edge. White lines are highlights.
    const [fill, edge = fill === 'wht' && !'lsd'.includes(kind) ? 'gry' : fill] = colors.split('/') as [Crayon, Crayon?];
    const n = rest.map(Number);
    if (!COLORS.includes(fill) || !COLORS.includes(edge) || !(Number(thick) > 0) || n.length < 2 || n.some((v) => !Number.isFinite(v))) throw new Error(`Can't draw "${line}"`);
    const pairs = Array.from({ length: Math.floor(n.length / 2) }, (_, i): Point => [n[i * 2]!, n[i * 2 + 1]!]);
    const make = (points: Point[], closed = true): Shape => ({ closed, filled: closed && kind === kind.toUpperCase(), points, fill, line: edge, thick: Number(thick) });
    const need = (ok: boolean) => { if (!ok) throw new Error(`Wrong numbers in "${line}"`); };
    switch (kind) {
      case 'C': case 'c': need(n.length === 3); return [make(round(n[0]!, n[1]!, n[2]!, n[2]!))];
      case 'E': case 'e': need(n.length === 4 || n.length === 5); return [make(round(n[0]!, n[1]!, n[2]!, n[3]!, n[4]))];
      case 'R': case 'r': { need(n.length === 4); const [x, y, w, h] = n as [number, number, number, number]; return [make([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])]; }
      case 'P': case 'p': need(n.length >= 6 && n.length % 2 === 0); return [make(pairs)];
      case 'B': case 'b': need(n.length >= 6 && n.length % 2 === 0); return [make(curve(pairs, true))];
      case 'l': need(n.length >= 4 && n.length % 2 === 0); return [make(pairs, false)];
      case 's': need(n.length >= 6 && n.length % 2 === 0); return [make(curve(pairs, false), false)];
      case 'd': need(n.length % 2 === 0); return pairs.map(([x, y]) => ({ ...make(round(x, y, 0.7, 0.7)), filled: false, thick: Number(thick) * 1.25 }));
      default: throw new Error(`Unknown shape "${line}"`);
    }
  });
  cache.set(picture, shapes);
  return shapes;
}

/** One pull of the crayon, or the paper wiped clean where a shape goes on top of others. */
type Pull = { wipe: Point[] } | { points: Point[]; color: Crayon; width: number; inside?: Point[] };

function dice(seed: number) {
  let state = (seed % 2147483646) + 1;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}

/** Roughens a line, the way a hand does. */
function shaky(points: Point[], much: number, random: () => number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]];
    out.push([a[0] + (random() - 0.5) * much, a[1] + (random() - 0.5) * much]);
    if (!b) break;
    const steps = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9);
    for (let k = 1; k <= steps; k++) {
      const t = k / (steps + 1);
      out.push([a[0] + (b[0] - a[0]) * t + (random() - 0.5) * much, a[1] + (b[1] - a[1]) * t + (random() - 0.5) * much]);
    }
  }
  return out;
}

/** Everything a hand would do to draw a picture, in order. The same picture always comes out the same. */
export function pulls(picture: string): Pull[] {
  const random = dice([...picture].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 1e9, 7));
  return read(picture).flatMap(({ closed, filled, points, fill, line, thick }) => {
    const out: Pull[] = [];
    const ring = closed ? [...points, points[0]!, points[1]!] : points;
    if (filled) {
      out.push({ wipe: points });
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      const reach = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 1;
      // Back and forth on a slant, each shape a little differently.
      const slant = -0.85 + (random() - 0.5) * 0.7;
      const [dx, dy] = [Math.cos(slant), Math.sin(slant)];
      let zigzag: Point[] = [];
      let side = 1;
      for (let d = -reach; d <= reach; d += 1.75 + random() * 0.5) {
        const half = Math.sqrt(Math.max(0, reach * reach - d * d)) + 1;
        const end = (s: number): Point => [cx - dy * d + dx * half * s + (random() - 0.5), cy + dx * d + dy * half * s + (random() - 0.5)];
        zigzag.push(end(side), end(-side));
        side = -side;
        if (zigzag.length >= 10) { out.push({ points: zigzag, color: fill, width: 2.5, inside: points }); zigzag = [zigzag.at(-1)!]; }
      }
      if (zigzag.length > 1) out.push({ points: zigzag, color: fill, width: 2.5, inside: points });
    }
    out.push({ points: shaky(ring, 0.7, random), color: line, width: 2.1 * thick });
    // Gone over twice, never quite in the same place.
    out.push({ points: shaky(ring, 1.3, random), color: line, width: 1.3 * thick });
    return out;
  });
}

const TILE = 128;
/** Wax that skips over the bumps in the paper. */
function wax(color: string): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = tile.height = TILE;
  const ctx = tile.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, TILE, TILE);
  const image = ctx.getImageData(0, 0, TILE, TILE);
  const random = dice(99);
  const bumps = Array.from({ length: TILE * TILE }, random);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const near = (i: number, j: number) => bumps[((y + j + TILE) % TILE) * TILE + ((x + i + TILE) % TILE)]!;
      const bump = (near(0, 0) * 2 + near(1, 0) + near(0, 1) + near(-1, 0) + near(0, -1)) / 6;
      image.data[(y * TILE + x) * 4 + 3] = bump < 0.34 ? 60 : bump < 0.42 ? 150 : 245;
    }
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

let box: Record<Crayon, HTMLCanvasElement> | undefined;
/** The crayons, colored from the design tokens. */
function crayons() {
  if (!box) {
    const styles = getComputedStyle(document.documentElement);
    box = Object.fromEntries(COLORS.map((name) => [name, wax(styles.getPropertyValue(`--crayon-${name}`).trim())])) as Record<Crayon, HTMLCanvasElement>;
  }
  return box;
}

const trace = (ctx: CanvasRenderingContext2D, points: Point[]) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
};

/** Draws some of a picture's pulls on a square canvas, `side` pixels wide. */
export function draw(ctx: CanvasRenderingContext2D, list: Pull[], side: number, from = 0, to = list.length) {
  const tiles = crayons();
  ctx.save();
  ctx.scale(side / 100, side / 100);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const pull of list.slice(from, to)) {
    if ('wipe' in pull) {
      ctx.globalCompositeOperation = 'destination-out';
      trace(ctx, pull.wipe);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      continue;
    }
    ctx.save();
    if (pull.inside) { trace(ctx, pull.inside); ctx.closePath(); ctx.clip(); }
    const pattern = ctx.createPattern(tiles[pull.color], 'repeat')!;
    // The grain is the paper's, so it stays the same size however big the picture is.
    pattern.setTransform(new DOMMatrix().scale(130 / side));
    ctx.strokeStyle = pattern;
    ctx.lineWidth = pull.width;
    trace(ctx, pull.points);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
