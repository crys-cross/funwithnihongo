/** Judges handwriting by comparing its strokes with a known character. The browser and the server run the same code on the same text. */
export type Point = readonly [x: number, y: number];
/** Always SAMPLES points, evenly spaced along the line. */
export type Stroke = readonly Point[];

const SAMPLES = 8;
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const STEPS = DIGITS.length - 1;
/** Characters per stroke, and the most strokes in one answer. No card needs more than 24. */
export const PER_STROKE = SAMPLES * 2;
export const MOST_STROKES = 30;

/** How far a drawing may stray, as a share of the character's size: on average, and for its worst stroke. */
const LIMIT = { mean: 0.13, worst: 0.24 };
/** A look-alike has to be this much closer than the right answer to win. */
const CLOSER = 0.9;

// Much faster than Math.hypot, and this runs millions of times.
const gap = (a: Point, b: Point) => { const [x, y] = [a[0] - b[0], a[1] - b[1]]; return Math.sqrt(x * x + y * y); };

/** The same line as evenly spaced points. */
export function resample(line: Stroke, count = SAMPLES): Point[] {
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1]! + gap(line[i - 1]!, line[i]!));
  const length = along.at(-1)!;
  let i = 0;
  return Array.from({ length: count }, (_, k) => {
    const at = (length * k) / (count - 1);
    while (i < line.length - 2 && along[i + 1]! < at) i++;
    const [a, b] = [line[i]!, line[Math.min(i + 1, line.length - 1)]!];
    const part = Math.min(1, (at - along[i]!) / (along[i + 1]! - along[i]! || 1));
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  });
}

/** Centered on 0, with its longer side 1. Where and how big it was written doesn't matter. */
function fit(strokes: readonly Stroke[]): Point[][] {
  const xs = strokes.flatMap((s) => s.map((p) => p[0]));
  const ys = strokes.flatMap((s) => s.map((p) => p[1]));
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(right - left, bottom - top) || 1;
  return strokes.map((s) => s.map(([x, y]): Point => [(x - (left + right) / 2) / size, (y - (top + bottom) / 2) / size]));
}

/** A drawing as text: two digits for each point. */
export function encode(strokes: readonly Stroke[]): string {
  if (!strokes.length) return '';
  const digit = (n: number) => DIGITS[Math.round(Math.min(1, Math.max(0, n + 0.5)) * STEPS)]!;
  return fit(strokes.map((s) => resample(s))).map((s) => s.map(([x, y]) => digit(x) + digit(y)).join('')).join('');
}

/** null if the text isn't a drawing. */
export function decode(ink: string): Point[][] | null {
  const count = ink.length / PER_STROKE;
  if (!Number.isInteger(count) || count < 1 || count > MOST_STROKES) return null;
  const numbers = [...ink].map((char) => DIGITS.indexOf(char));
  if (numbers.includes(-1)) return null;
  return Array.from({ length: count }, (_, s) => Array.from({ length: SAMPLES }, (_, p): Point => {
    const i = s * PER_STROKE + p * 2;
    return [numbers[i]! / STEPS - 0.5, numbers[i + 1]! / STEPS - 0.5];
  }));
}

type Match = { mean: number; worst: number };
const passes = ({ mean, worst }: Match) => mean <= LIMIT.mean && worst <= LIMIT.worst;
const summary = (costs: number[]): Match => ({ mean: costs.reduce((a, b) => a + b, 0) / costs.length, worst: Math.max(...costs) });

const apart = (a: Stroke, b: Stroke) => a.reduce((sum, p, i) => sum + gap(p, b[i]!), 0) / a.length;
const apartEitherWay = (a: Stroke, b: Stroke) => Math.min(apart(a, b), a.reduce((sum, p, i) => sum + gap(p, b[b.length - 1 - i]!), 0) / a.length);

const inOrder = (drawn: Stroke[], model: Stroke[]) => summary(drawn.map((stroke, i) => apart(stroke, model[i]!)));

/** Pairs up strokes drawn in any order and direction: the closest pairs first, then swaps for as long as that helps. */
export function anyOrder(drawn: Stroke[], model: Stroke[]): Match {
  const cost = drawn.map((a) => model.map((b) => apartEitherWay(a, b)));
  const pairs = cost.flatMap((row, i) => row.map((c, j) => [c, i, j] as const)).toSorted((a, b) => a[0] - b[0]);
  const partner = drawn.map(() => -1);
  const taken = new Set<number>();
  for (const [, i, j] of pairs) if (partner[i] === -1 && !taken.has(j)) { partner[i] = j; taken.add(j); }
  for (let better = true; better;) {
    better = false;
    for (let i = 0; i < partner.length; i++) {
      for (let k = i + 1; k < partner.length; k++) {
        const [a, b] = [partner[i]!, partner[k]!];
        if (cost[i]![b]! + cost[k]![a]! < cost[i]![a]! + cost[k]![b]! - 1e-9) { partner[i] = b; partner[k] = a; better = true; }
      }
    }
  }
  return summary(partner.map((j, i) => cost[i]![j]!));
}

/** Characters as text. `ways` are the accepted ways to write each, the usual one first. `like` lists its closest look-alikes, and `others` holds those from outside the pack. */
export type Pack = { ways: Record<string, string[]>; like: Record<string, string>; others: Record<string, string> };

const ways = new Map<string, Point[][][]>();
const like = new Map<string, Point[][][]>();
const ready = (ink: string) => fit(decode(ink)!);

export function addPack(pack: Pack) {
  for (const [char, list] of Object.entries(pack.ways)) ways.set(char, list.map(ready));
  for (const [char, list] of Object.entries(pack.like)) like.set(char, [...list].flatMap((other) => (pack.ways[other] ?? [pack.others[other]!]).map(ready)));
}

/** The strokes of one character in the right order, or null if its pack isn't loaded. */
export const strokesOf = (char: string): Point[][] | null => ways.get(char)?.[0] ?? null;

export type Verdict = 'wrong' | 'right' | 'out-of-order';

function judgeOne(char: string, strokes: Stroke[]): Verdict {
  const drawn = fit(strokes);
  let best = Infinity;
  let ordered = false;
  for (const model of ways.get(char) ?? []) {
    if (model.length !== drawn.length) continue;
    const loose = anyOrder(drawn, model);
    // The right order comes first, so messy writing isn't mistaken for the wrong order.
    const strict = passes(inOrder(drawn, model));
    if (!strict && !passes(loose)) continue;
    best = Math.min(best, loose.mean);
    ordered ||= strict;
  }
  if (best === Infinity) return 'wrong';
  const beaten = like.get(char)?.some((other) => other.length === drawn.length && anyOrder(drawn, other).mean < best * CLOSER);
  return beaten ? 'wrong' : ordered ? 'right' : 'out-of-order';
}

const middle = (strokes: Stroke[]) => { const xs = strokes.flatMap((s) => s.map((p) => p[0])); return (Math.min(...xs) + Math.max(...xs)) / 2; };

/** Judges a card. きゃ is two characters, written side by side. */
export function judge(card: string, ink: string): Verdict {
  const drawn = decode(ink);
  if (!drawn) return 'wrong';
  const [first, second] = [...card];
  if (!first) return 'wrong';
  if (!second) return judgeOne(first, drawn);
  let verdict: Verdict = 'wrong';
  const splits = [
    // Written one after the other, as almost everyone does.
    ...Array.from({ length: drawn.length - 1 }, (_, i) => ({ a: drawn.slice(0, i + 1), b: drawn.slice(i + 1), inTurn: true })),
    // Or in any order: the strokes furthest left belong to the first one.
    ...drawn.map((s) => middle([s])).toSorted((x, y) => x - y).slice(1).map((edge) => ({ a: drawn.filter((s) => middle([s]) < edge), b: drawn.filter((s) => middle([s]) >= edge), inTurn: false })),
  ];
  for (const { a, b, inTurn } of splits) {
    if (!a.length || !b.length || middle(a) >= middle(b)) continue;
    const both = [judgeOne(first, a), judgeOne(second, b)];
    if (both.includes('wrong')) continue;
    if (inTurn && !both.includes('out-of-order')) return 'right';
    verdict = 'out-of-order';
  }
  return verdict;
}
