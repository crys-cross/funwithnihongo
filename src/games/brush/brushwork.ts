import { type Point, resample, strokesOf } from '../../../shared/ink.ts';

/** A stroke as it was drawn. Each point also has how wide the brush was there, from 0 to 1. */
export type Drawn = { x: number; y: number; wide: number }[];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lays ink along a stroke: round where the brush lands, thinner where it moves fast, and tapering as it lifts. */
export function ink(ctx: CanvasRenderingContext2D, stroke: Drawn, size: number, finished: boolean) {
  if (!stroke.length) return;
  const total = stroke.length;
  let before = stroke[0]!;
  for (let i = 0; i < total; i++) {
    const at = stroke[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(at.x - before.x, at.y - before.y) / (size * 0.12)));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const left = total - 1 - lerp(Math.max(0, i - 1), i, t);
      const lift = finished && total > 4 ? Math.min(1, 0.3 + (left / Math.min(6, total * 0.3)) * 0.7) : 1;
      ctx.beginPath();
      ctx.arc(lerp(before.x, at.x, t), lerp(before.y, at.y, t), (size / 2) * lerp(before.wide, at.wide, t) * lift, 0, 7);
      ctx.fill();
    }
    before = at;
  }
}

/** Stored points are rounded, which makes lines shake. Straightens what was meant to be straight and evens out gentle bends, but keeps corners. */
function steady(points: Point[]): Point[] {
  const [a, z] = [points[0]!, points.at(-1)!];
  const long = Math.hypot(z[0] - a[0], z[1] - a[1]);
  const off = (p: Point) => Math.abs((z[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (z[1] - a[1])) / (long || 1);
  if (long > 0.1 && points.every((p) => off(p) < 0.014)) return points.map((_, i): Point => [lerp(a[0], z[0], i / (points.length - 1)), lerp(a[1], z[1], i / (points.length - 1))]);
  return points.map((p, i): Point => {
    const [before, after] = [points[i - 1], points[i + 1]];
    if (!before || !after) return p;
    const turn = Math.atan2(after[1] - p[1], after[0] - p[0]) - Math.atan2(p[1] - before[1], p[0] - before[0]);
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 0.7) return p;
    return [(before[0] + 2 * p[0] + after[0]) / 4, (before[1] + 2 * p[1] + after[1]) / 4];
  });
}

/** A curve through a few points, for drawing the stored strokes smoothly. */
function smooth(points: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i]!, points[i]!, points[i + 1]!, points[i + 2] ?? points[i + 1]!];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const curve = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([curve(0), curve(1)]);
    }
  }
  out.push(points.at(-1)!);
  return resample(out, 40);
}

const SMALL = 'ゃゅょャュョ';
/** How much of its cell a character fills. */
const FILL = 0.74;

/** Where a card's characters go on a sheet: one in the middle, or two side by side with the second one small. */
export function cellsOf(card: string, width: number, height: number) {
  const chars = [...card];
  const side = Math.min(height, width / chars.length);
  return chars.map((char, i) => ({ char, side, x: width / 2 + (i - (chars.length - 1) / 2) * side, y: height / 2 }));
}

/** A card's strokes in the right order, laid out on a sheet of this size. */
export function modelStrokes(card: string, width: number, height: number): Point[][] {
  return cellsOf(card, width, height).flatMap(({ char, side, x, y }) => {
    const small = SMALL.includes(char);
    const scale = side * FILL * (small ? 0.6 : 1);
    const [dx, dy] = small ? [-side * 0.1, side * 0.16] : [0, 0];
    return (strokesOf(char) ?? []).map((stroke) => smooth(steady(stroke)).map(([px, py]): Point => [x + dx + px * scale, y + dy + py * scale]));
  });
}

/** Seconds to draw one stroke at a readable pace, and the rest after it. */
const PACE = 0.42;
const REST = 0.16;
export const lengthOf = (strokes: Point[][]) => strokes.length * (PACE + REST);

/** Draws strokes one after another, each numbered where it starts. `time` is in seconds. */
export function drawOrder(ctx: CanvasRenderingContext2D, strokes: Point[][], time: number, look: { size: number; ink: string; now: string; number: string; paper: string }) {
  const { size } = look;
  strokes.forEach((stroke, i) => {
    const part = Math.min(1, Math.max(0, (time - i * (PACE + REST)) / PACE));
    if (part === 0) return;
    const shown = stroke.slice(0, Math.max(2, Math.ceil(part * stroke.length)));
    ctx.fillStyle = part < 1 ? look.now : look.ink;
    ink(ctx, shown.map(([x, y]) => ({ x, y, wide: 1 })), size, part === 1);
  });
  // Numbers go on last, so no stroke covers one.
  const placed: Point[] = [];
  const r = Math.max(8, size * 0.62);
  ctx.font = `900 ${r * 1.35}px "Zen Kaku Gothic New"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  strokes.forEach((stroke, i) => {
    if (time < i * (PACE + REST)) return;
    const [[x0, y0], [x1, y1]] = [stroke[0]!, stroke[4]!];
    const long = Math.hypot(x1 - x0, y1 - y0) || 1;
    // Just before the start, moved aside if another number is already there.
    let at: Point = [x0 - ((x1 - x0) / long) * r * 1.2, y0 - ((y1 - y0) / long) * r * 1.2];
    for (let turn = 1; turn < 8 && placed.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < r * 1.9); turn++) {
      const angle = Math.atan2(y0 - y1, x0 - x1) + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * 0.8;
      at = [x0 + Math.cos(angle) * r * 1.9, y0 + Math.sin(angle) * r * 1.9];
    }
    placed.push(at);
    ctx.fillStyle = look.paper;
    ctx.beginPath();
    ctx.arc(at[0], at[1], r, 0, 7);
    ctx.fill();
    ctx.fillStyle = look.number;
    ctx.fillText(String(i + 1), at[0], at[1] + r * 0.06);
  });
}
