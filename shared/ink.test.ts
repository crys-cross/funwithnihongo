import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import { hiragana, katakana } from './kana.ts';
import { addPack, anyOrder, decode, encode, judge, MOST_STROKES, type Pack, PER_STROKE, type Point, strokesOf } from './ink.ts';

const names = ['kana', 'n5', 'n4', 'n3', 'n2', 'n1'] as const;
const packs = Object.fromEntries(names.map((name) => [name, JSON.parse(readFileSync(new URL(`./strokes/${name}.json`, import.meta.url), 'utf8')) as Pack]));
beforeAll(() => { for (const pack of Object.values(packs)) addPack(pack); });

/** The same numbers every run. */
function dice(seed: number) {
  let state = seed;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}
type Drawing = readonly (readonly Point[])[];
/** Someone writing quickly: leaning, stretched, with every stroke a little off. */
function messy(strokes: Drawing, random: () => number): Point[][] {
  const off = (much: number) => (random() - 0.5) * much;
  const [lean, stretch] = [off(0.3), 1 + off(0.35)];
  return strokes.map((stroke) => {
    const [dx, dy, grow, [x0, y0]] = [off(0.14), off(0.14), 1 + off(0.3), stroke[0]!];
    return stroke.map(([x, y]): Point => {
      const px = x0 + (x - x0) * grow + dx + off(0.03);
      const py = y0 + (y - y0) * grow + dy + off(0.03);
      return [px * stretch + py * lean, py];
    });
  });
}
const backwards = (strokes: Drawing) => strokes.toReversed().map((s) => s.toReversed());
const at = (strokes: Drawing, dx: number, size = 1): Point[][] => strokes.map((s) => s.map(([x, y]): Point => [x * size + dx, y * size]));
const kana = [...new Set([...hiragana.all, ...katakana.all].flatMap((card) => [...card]))];

test('the packs cover every card', () => {
  expect(names.map((name) => Object.keys(packs[name]!.ways).length)).toEqual([148, 79, 166, 367, 367, 1232]);
  expect(kana.filter((char) => !strokesOf(char))).toEqual([]);
  for (const pack of Object.values(packs)) {
    const inks = [...Object.values(pack.ways).flat(), ...Object.values(pack.others)];
    expect(inks.filter((ink) => !decode(ink))).toEqual([]);
  }
});

describe.each(names)('writing from the %s pack', (name) => {
  const chars = Object.keys(packs[name]!.ways);
  test('every character is right as printed, and noticed when written backwards', () => {
    expect(chars.filter((char) => packs[name]!.ways[char]!.some((ink) => judge(char, ink) !== 'right'))).toEqual([]);
    expect(chars.filter((char) => judge(char, encode(backwards(strokesOf(char)!))) === 'wrong')).toEqual([]);
  });
  test('messy writing passes, and its order is trusted', () => {
    const random = dice(7);
    const verdicts = chars.flatMap((char) => [0, 1].map(() => judge(char, encode(messy(strokesOf(char)!, random)))));
    const share = (verdict: string) => verdicts.filter((v) => v === verdict).length / verdicts.length;
    expect(share('wrong')).toBeLessThan(0.03);
    expect(share('out-of-order')).toBeLessThan(0.02);
  });
  test('its look-alikes are refused', () => {
    const pairs = Object.entries(packs[name]!.like).flatMap(([char, others]) => [...others].map((other) => [char, other] as const));
    expect(pairs.filter(([char, other]) => (packs[name]!.ways[other] ?? [packs[name]!.others[other]!]).some((ink) => judge(char, ink) !== 'wrong'))).toEqual([]);
  });
});

test('famous look-alikes are told apart both ways', () => {
  for (const [a, b] of ['シツ', 'ソン', 'はほ', 'るろ', 'めぬ', 'われ', 'クケ', '土士', '未末', '千干', '日目', '人入', '大犬', '待持']) {
    expect([a, b, judge(a!, encode(strokesOf(b!)!))]).toEqual([a, b, 'wrong']);
    expect([b, a, judge(b!, encode(strokesOf(a!)!))]).toEqual([b, a, 'wrong']);
  }
});

test('size and place on the paper make no difference', () => {
  expect(judge('木', encode(at(strokesOf('木')!, 400, 90)))).toBe('right');
});

test('only the order is wrong when 十 starts with its upright', () => {
  const [across, down] = strokesOf('十')!;
  expect(judge('十', encode([down!, across!]))).toBe('out-of-order');
});

test('combinations are two characters side by side', () => {
  const cards = [...hiragana.all, ...katakana.all].filter((card) => card.length === 2);
  const write = (card: string) => [...at(strokesOf(card[0]!)!, 0), ...at(strokesOf(card[1]!)!, 0.95, 0.6)];
  expect(cards.filter((card) => judge(card, encode(write(card))) !== 'right')).toEqual([]);
  expect(judge('きゃ', encode(strokesOf('き')!))).toBe('wrong');
  expect(judge('きゃ', encode([...at(strokesOf('ゃ')!, 0), ...at(strokesOf('き')!, 1)]))).toBe('wrong');
  expect(judge('きゃ', encode([...at(strokesOf('ゃ')!, 1), ...at(strokesOf('き')!, 0)]))).toBe('out-of-order');
});

test('broken drawings are refused', () => {
  const good = encode(strokesOf('か')!);
  for (const bad of ['', good.slice(1), `${good.slice(0, -1)}!`, '!'.repeat(PER_STROKE), 'A'.repeat(PER_STROKE * (MOST_STROKES + 1)), 'A'.repeat(PER_STROKE)]) {
    expect(judge('か', bad)).toBe('wrong');
  }
  expect(judge('？', good)).toBe('wrong');
  expect(judge('', good)).toBe('wrong');
  expect(anyOrder([], []).mean).toBeNaN();
});

test('no way of writing one kana passes for another, unless they share a shape', () => {
  const { ways } = packs.kana!;
  const shape = (char: string) => 'へべぺ'.includes(char) || 'ヘベペ'.includes(char) || 'ゃゅょやゆよャュョヤユヨ'.includes(char);
  const mixed = kana.flatMap((card) => kana.filter((other) => other !== card && !(shape(card) && shape(other)) && ways[other]!.some((ink) => judge(card, ink) !== 'wrong')).map((other) => other + card));
  expect(mixed).toEqual([]);
});

test('a combination counts even when the small kana comes first', () => {
  for (const card of ['びゃ', 'ぎゅ', 'ピョ', 'しゃ']) {
    const [first, second] = [at(strokesOf(card[0]!)!, 0), at(strokesOf(card[1]!)!, 0.8, 0.6)];
    expect([card, judge(card, encode([...second, ...first]))]).toEqual([card, 'out-of-order']);
  }
});
