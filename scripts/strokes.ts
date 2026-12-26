// Builds shared/strokes/: how each character is written, one file for the kana and one for each JLPT level.
// Source: KanjiVG by Ulrich Apel and contributors, CC BY-SA 3.0. The files built from it keep that licence.
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { anyOrder, decode, encode, type Pack, type Point, resample } from '../shared/ink.ts';
import { hiragana, katakana } from '../shared/kana.ts';
import kanji from '../shared/kanji.json' with { type: 'json' };

const RELEASE = '20260714';
const SOURCE = `https://github.com/KanjiVG/kanjivg/releases/download/r${RELEASE}/kanjivg-${RELEASE}.xml.gz`;

/** Follows an SVG path. KanjiVG only uses these commands. */
function trace(path: string): Point[] {
  const parts = path.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g)!;
  const line: Point[] = [];
  let [i, command, x, y, bendX, bendY] = [0, '', 0, 0, 0, 0];
  const next = () => Number(parts[i++]);
  while (i < parts.length) {
    if (/[a-zA-Z]/.test(parts[i]!)) command = parts[i++]!;
    const relative = command === command.toLowerCase();
    const [ox, oy] = relative ? [x, y] : [0, 0];
    const kind = command.toUpperCase();
    if (kind === 'M' || kind === 'L') {
      [x, y] = [ox + next(), oy + next()];
      line.push([x, y]);
      [bendX, bendY] = [x, y];
      if (kind === 'M') command = relative ? 'l' : 'L';
    } else if (kind === 'C' || kind === 'S') {
      const [ax, ay] = kind === 'C' ? [ox + next(), oy + next()] : [2 * x - bendX, 2 * y - bendY];
      const [bx, by, cx, cy] = [ox + next(), oy + next(), ox + next(), oy + next()];
      for (let k = 1; k <= 12; k++) {
        const [t, u] = [k / 12, 1 - k / 12];
        line.push([u ** 3 * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t ** 3 * cx, u ** 3 * y + 3 * u * u * t * ay + 3 * u * t * t * by + t ** 3 * cy]);
      }
      [x, y, bendX, bendY] = [cx, cy, bx, by];
    } else throw new Error(`Unknown path command ${command} in ${path}`);
  }
  return line;
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Could not download the strokes: ${response.status}`);
const xml = gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8');
const lines = new Map<string, Point[][]>();
for (const [, code, body] of xml.matchAll(/<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g)) {
  lines.set(String.fromCodePoint(parseInt(code!, 16)), [...body!.matchAll(/<path [^>]*?\bd="([^"]+)"/g)].map((m) => trace(m[1]!)));
}

// Strokes that many people run together, though the usual count keeps them apart. Marks like ゛ come after these.
const JOINED: Record<string, number> = { さ: 1, ざ: 1, き: 2, ぎ: 2, ふ: 0, ぶ: 0, ぷ: 0 };
/** そ is one stroke in print, but often two by hand: this much of it first. */
const SPLIT: Record<string, number> = { そ: 0.22, ぞ: 0.22 };

function waysToWrite(char: string): string[] {
  const usual = lines.get(char);
  if (!usual) throw new Error(`KanjiVG has no ${char}`);
  const all = [usual];
  const join = JOINED[char];
  if (join !== undefined) all.push(usual.flatMap((line, i) => (i === join ? [[...line, ...usual[join + 1]!]] : i === join + 1 ? [] : [line])));
  const split = SPLIT[char];
  if (split !== undefined) {
    const fine = resample(usual[0]!, 50);
    const at = Math.round(50 * split);
    all.push([fine.slice(0, at), fine.slice(at), ...usual.slice(1)]);
  }
  return all.map(encode);
}

const sets: Record<string, string[]> = {
  kana: [...new Set([...hiragana.all, ...katakana.all].flatMap((card) => [...card]))],
  ...Object.fromEntries([5, 4, 3, 2, 1].map((level) => [`n${level}`, Object.keys(kanji[String(level) as keyof typeof kanji])])),
};
const written = new Map(Object.values(sets).flat().map((char) => [char, waysToWrite(char)]));

/** Closer than this and nobody could tell them apart by shape, like へ and ヘ. */
const SAME = 0.025;
/** Slightly past what the judge accepts, so every look-alike that could pass is caught. */
const NEAR = { mean: 0.14, worst: 0.26 };
const CLOSEST = 4;
const isKana = new Set(sets.kana);
const centresOf = (strokes: Point[][]) => strokes.map((s): Point => [s.reduce((n, p) => n + p[0], 0) / s.length, s.reduce((n, p) => n + p[1], 0) / s.length]);
type Way = { char: string; strokes: Point[][]; centres: Point[] };
const allWays = [...written].flatMap(([char, list]) => list.map((ink): Way => { const strokes = decode(ink)!; return { char, strokes, centres: centresOf(strokes) }; }));
const byCount = Map.groupBy(allWays, (way) => way.strokes.length);
/** Strokes are never closer than their centres, in either direction. This rules out most pairs without comparing them. */
const hopeless = ({ centres: mine }: Way, { centres: theirs }: Way) => {
  let sum = 0;
  for (const [x, y] of mine) {
    let nearest = Infinity;
    for (const [u, v] of theirs) nearest = Math.min(nearest, (x - u) ** 2 + (y - v) ** 2);
    sum += Math.sqrt(nearest);
    if (nearest >= NEAR.worst ** 2 || sum >= NEAR.mean * mine.length) return true;
  }
  return false;
};

/** The characters someone could write by mistake for this one. Kana are only confused with kana, and kanji with kanji. */
function lookAlikes(char: string): string {
  const nearest = new Map<string, number>();
  // Every accepted way of writing it, against every way of writing the others.
  for (const mine of allWays.filter((way) => way.char === char)) {
    for (const other of byCount.get(mine.strokes.length)!) {
      if (other.char === char || isKana.has(other.char) !== isKana.has(char) || hopeless(mine, other)) continue;
      const { mean, worst } = anyOrder(mine.strokes, other.strokes);
      if (mean > SAME && mean < NEAR.mean && worst < NEAR.worst) nearest.set(other.char, Math.min(mean, nearest.get(other.char) ?? Infinity));
    }
  }
  return [...nearest].toSorted((a, b) => a[1] - b[1]).slice(0, CLOSEST).map(([other]) => other).join('');
}

for (const [name, chars] of Object.entries(sets)) {
  const here = new Set(chars);
  const like = Object.fromEntries(chars.map((char) => [char, lookAlikes(char)]).filter(([, list]) => list));
  const outside = [...new Set(Object.values(like).join(''))].filter((char) => !here.has(char));
  const pack: Pack = {
    ways: Object.fromEntries(chars.map((char) => [char, written.get(char)!])),
    like,
    others: Object.fromEntries(outside.map((char) => [char, written.get(char)![0]!])),
  };
  writeFileSync(new URL(`../shared/strokes/${name}.json`, import.meta.url), `${JSON.stringify(pack)}\n`);
  console.log(`${name}: ${chars.length} characters, ${outside.length} look-alikes from elsewhere`);
}
