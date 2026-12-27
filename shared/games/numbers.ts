import { toHiragana, toRomaji } from 'wanakana';
import { kunrei } from '../answers.ts';
import { SECONDS, shuffle, whole } from '../deck.ts';
import type { BaseSettings, Rules } from './types.ts';

export type NumberSettings = BaseSettings & {
  /** Show kanji and ask for digits, instead of the other way round. */
  kanji: boolean;
  /** The highest number that can come up: a power of ten. */
  limit: number;
  /** How many cards to draw. A low limit may hold fewer. */
  count: number;
};

/** 10 to 1,000,000,000,000. */
export const limits = Array.from({ length: 12 }, (_, i) => 10 ** (i + 1));
export const MOST_CARDS = 200;
/** The most characters an answer can have. The box, the check and the server all use this one. */
export const LONGEST = 64;

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const HUNDREDS: Record<number, string> = { 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' };
const THOUSANDS: Record<number, string> = { 1: 'せん', 3: 'さんぜん', 8: 'はっせん' };
/** The other everyday ways to say the last digit, and the tens. */
const ALSO_ONES: Record<number, string[]> = { 4: ['し'], 7: ['しち'], 9: ['く'] };
const ALSO_TENS: Record<number, string[]> = { 4: ['しじゅう'], 7: ['しちじゅう'], 9: ['くじゅう'] };

/** Japanese counts in ten-thousands, so each part is four digits and the word after it. */
const UNITS = [
  { kanji: '', kana: '' }, { kanji: '万', kana: 'まん' }, { kanji: '億', kana: 'おく' }, { kanji: '兆', kana: 'ちょう' },
];

type Part = { digits: [thousands: number, hundreds: number, tens: number, ones: number]; unit: number };
function partsOf(value: number): Part[] {
  const parts: Part[] = [];
  for (let unit = UNITS.length - 1; unit >= 0; unit--) {
    const four = Math.floor(value / 10 ** (unit * 4)) % 10000;
    if (four) parts.push({ digits: [Math.floor(four / 1000), Math.floor(four / 100) % 10, Math.floor(four / 10) % 10, four % 10], unit });
  }
  return parts;
}

/** 三百四十二, in groups that end in 兆, 億 or 万. A long number may only break between them. */
export const kanjiGroups = (value: number): string[] => partsOf(value).map(({ digits: [a, b, c, d], unit }) => {
  const place = (digit: number, name: string) => (digit === 0 ? '' : digit === 1 ? name : DIGITS[digit] + name);
  // 千 stands alone, but it's 一千万 and 一千億.
  return (a === 1 && unit ? '一千' : place(a, '千')) + place(b, '百') + place(c, '十') + DIGITS[d] + UNITS[unit]!.kanji;
});
const toKanji = (value: number) => kanjiGroups(value).join('');

/** Every accepted way to say each piece of a number, the usual one first. */
function pieces(value: number): string[][] {
  return partsOf(value).flatMap(({ digits: [a, b, c, d], unit }) => {
    const list: string[][] = [];
    if (a) list.push(a === 1 ? (unit ? ['いっせん', 'せん'] : ['せん', 'いっせん']) : [THOUSANDS[a] ?? `${ONES[a]}せん`]);
    if (b) list.push([HUNDREDS[b] ?? `${ONES[b]}ひゃく`]);
    if (c) list.push([c === 1 ? 'じゅう' : `${ONES[c]}じゅう`, ...(ALSO_TENS[c] ?? [])]);
    if (unit === 3) list.push(['いっちょう']);
    else {
      if (d) list.push([ONES[d]!, ...(unit ? [] : ALSO_ONES[d] ?? [])]);
      if (unit) list.push([UNITS[unit]!.kana]);
    }
    return list;
  });
}

/** The usual reading, piece by piece: さんびゃく, よんじゅう, に. */
export const readingOf = (value: number) => pieces(value).map(([usual]) => usual!);

const cache = new Map<number, string[]>();
function readings(value: number): string[] {
  let list = cache.get(value);
  if (!list) {
    list = pieces(value).reduce<string[]>((all, ways) => all.flatMap((start) => ways.map((way) => start + way)), ['']);
    cache.set(value, list);
  }
  return list;
}

const kanjiValue: Record<string, number> = Object.fromEntries(DIGITS.map((kanji, i) => [kanji, i]));
const PLACES: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const MYRIADS: Record<string, number> = { 万: 1e4, 億: 1e8, 兆: 1e12 };
function fromKanji(text: string): number {
  let [total, four, digit] = [0, 0, 0];
  for (const char of text) {
    if (char in PLACES) { four += (digit || 1) * PLACES[char]!; digit = 0; }
    else if (char in MYRIADS) { total += (four + digit) * MYRIADS[char]!; four = digit = 0; }
    else digit = kanjiValue[char] ?? NaN;
  }
  return total + four + digit;
}

/** A card is the text it shows, so it also says which way round it's asked. */
export const isKanji = (card: string) => !/^\d/.test(card);
export const valueOf = (card: string) => (isKanji(card) ? fromKanji(card) : Number(card));

/** Small letters only, without spaces, and with ū and ō written out. */
const tidy = (typed: string) => typed.normalize('NFKC').toLowerCase().replace(/[\s,.-]/g, '').replaceAll('’', "'").replaceAll('ū', 'uu').replaceAll('ō', 'ou');

/**
 * Turns romaji into hiragana as it's typed. Between the parts of a number, an n before a vowel or y
 * is always ん: sanoku is さんおく, because no number has のく, にち or にょん in it.
 */
export function toReading(typed: string): string {
  const text = tidy(typed)
    .replaceAll('tch', 'cch')
    .replace(/n{3,}/g, 'nn')
    // Two n before any other letter are one ん: sannbyaku.
    .replace(/nn(?=[^aiueoyn'])/g, 'n')
    .replace(/(?:n+'?|(?<=ん)')(?=oku|ic|it|iss|yon)/g, (n) => (n === "'" ? '' : "n'"));
  // The end of a word: one n may still become な, two are ん.
  return toHiragana(text.replace(/nn$/, "n'"));
}

/** What the box shows while typing. An n on its own stays a letter until it's clear what it is. */
export function showReading(typed: string): string {
  const reading = toReading(typed);
  return /(?<!n)n$/.test(tidy(typed)) ? reading.replace(/ん$/, 'n') : reading;
}

const digitsOf = (typed: string) => typed.normalize('NFKC').replace(/[\s,、]/g, '');

export function isNumber(card: string, typed: string): boolean {
  if (typed.length > LONGEST) return false;
  if (isKanji(card)) return digitsOf(typed) === String(valueOf(card));
  const reading = toReading(typed);
  return reading !== '' && readings(valueOf(card)).includes(reading);
}

/** One n or two, with or without an apostrophe, all count as the same when a word isn't finished. */
const loose = (romaji: string) => romaji.replaceAll("'", '').replace(/nn?/g, 'n').replaceAll('jy', 'j').replaceAll('tch', 'cch');

/** True if `typed` could still become an answer for this card, like the second n of sann. */
export function continuesNumber(card: string, typed: string): boolean {
  if (isKanji(card)) return String(valueOf(card)).startsWith(digitsOf(typed));
  const start = loose(toRomaji(tidy(typed)));
  return readings(valueOf(card)).some((reading) => {
    const romaji = toRomaji(reading);
    return [romaji, kunrei(romaji)].some((spelled) => loose(spelled).startsWith(start));
  });
}

/** Above this, a number has at most three digits that aren't zero, so it's never a chore to type. */
const ROUND_FROM = 10_000;
/** Up to here a deck picks from a full list. Above it there are far more numbers than cards. */
const LISTED = 1000;

function roundNumber(length: number, random: () => number): number {
  const digit = () => 1 + Math.floor(random() * 9);
  let value = digit() * 10 ** (length - 1);
  const places = shuffle(Array.from({ length: length - 1 }, (_, i) => i), random).slice(0, Math.floor(random() * 3));
  for (const place of places) value += digit() * 10 ** place;
  return value;
}

/** Different numbers of one length, as many as asked for or as there are. */
function draw(length: number, count: number, random: () => number): number[] {
  const [from, to] = [10 ** (length - 1), 10 ** length];
  if (from < LISTED) return shuffle(Array.from({ length: to - from }, (_, i) => from + i), random).slice(0, count);
  const found = new Set<number>();
  // A few tries each is plenty. After that, step through the lowest numbers, so it always ends.
  for (let tries = count * 20; tries > 0 && found.size < count; tries--) {
    found.add(from >= ROUND_FROM ? roundNumber(length, random) : from + Math.floor(random() * (to - from)));
  }
  for (let next = from; found.size < count; next += from >= ROUND_FROM ? from / 1000 : 1) found.add(next);
  return [...found];
}

const deckSize = ({ limit, count }: NumberSettings) => Math.min(limit, count);

export const numbers: Rules<NumberSettings> = {
  defaults: { seconds: 60, kanji: false, limit: 100, count: 20 },
  readSettings(input) {
    if (typeof input !== 'object' || input === null) return null;
    const { seconds, kanji, limit, count } = input as Record<string, unknown>;
    if (seconds !== null && !whole(seconds, SECONDS.min, SECONDS.max)) return null;
    if (typeof kanji !== 'boolean' || !limits.includes(limit as number) || !whole(count, 1, MOST_CARDS)) return null;
    return { seconds, kanji, limit: limit as number, count };
  },
  deckSize,
  buildDeck(settings, random = Math.random) {
    const { limit, kanji } = settings;
    const size = deckSize(settings);
    const lengths = limits.indexOf(limit) + 1;
    // Each length gives one card at a time until it runs out, so short and long numbers come up equally often.
    const room = shuffle(Array.from({ length: lengths }, (_, i) => ({ length: i + 1, left: 9 * 10 ** i, take: 0 })), random);
    // The limit itself is the only number of its length. It's one more in the longest group.
    const longest = room.find(({ length }) => length === lengths)!;
    longest.left += 1;
    for (let dealt = 0; dealt < size;) {
      for (const group of room) if (group.left > 0 && dealt < size) { group.left -= 1; group.take += 1; dealt += 1; }
    }
    const picked = room.flatMap((group) => {
      const all = 9 * 10 ** (group.length - 1);
      const withLimit = group === longest && (group.take > all || random() * (Math.min(all, MOST_CARDS) + 1) < group.take);
      return [...draw(group.length, group.take - (withLimit ? 1 : 0), random), ...(withLimit ? [limit] : [])];
    });
    return shuffle(picked, random).map((value) => (kanji ? toKanji(value) : String(value)));
  },
  isCorrect: isNumber,
  longest: LONGEST,
};
