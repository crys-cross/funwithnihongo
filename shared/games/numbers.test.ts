import { toRomaji } from 'wanakana';
import { describe, expect, it, test } from 'vitest';
import { continuesNumber, isKanji, isNumber, kanjiGroups, limits, LONGEST, MOST_CARDS, numbers, type NumberSettings, readingOf, showReading, toReading, valueOf } from './numbers.ts';

const TRILLION = 10 ** 12;
const kanji = (value: number) => kanjiGroups(value).join('');
/** The same numbers every time. */
function seeded(seed = 1) {
  let state = seed;
  return () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
}

test.each([
  [1, '一', 'いち'], [10, '十', 'じゅう'], [100, '百', 'ひゃく'], [300, '三百', 'さんびゃく'], [600, '六百', 'ろっぴゃく'], [800, '八百', 'はっぴゃく'],
  [342, '三百四十二', 'さんびゃくよんじゅうに'], [1000, '千', 'せん'], [1111, '千百十一', 'せんひゃくじゅういち'], [3000, '三千', 'さんぜん'], [8000, '八千', 'はっせん'],
  [10_000, '一万', 'いちまん'], [100_000, '十万', 'じゅうまん'], [10_000_000, '一千万', 'いっせんまん'], [3_050_000, '三百五万', 'さんびゃくごまん'],
  [100_000_000, '一億', 'いちおく'], [300_000_000, '三億', 'さんおく'], [100_000_000_000, '一千億', 'いっせんおく'], [TRILLION, '一兆', 'いっちょう'],
])('%d is %s, %s', (value, written, said) => {
  expect(kanji(value)).toBe(written);
  expect(readingOf(value).join('')).toBe(said);
});

test.each([
  ['3', 'san'], ['3', 'sann'], ['3', 'さん'], ['3', 'サン'], ['4', 'yon'], ['4', 'shi'], ['4', 'si'], ['7', 'nana'], ['7', 'shichi'], ['7', 'siti'], ['9', 'kyuu'], ['9', 'ku'],
  ['14', 'juuyon'], ['14', 'juushi'], ['14', 'zyuusi'], ['40', 'yonjuu'], ['40', 'shijuu'], ['342', 'sanbyaku yonjuu ni'], ['342', 'san-byaku-yon-juu-ni'],
  ['1000', 'sen'], ['1000', 'issen'], ['1001', 'senichi'], ['1001', 'sennichi'], ['1001', "sen'ichi"], ['1002', 'senni'], ['1002', 'sennni'], ['1004', 'senyon'], ['1004', 'sennyon'], ['1007', 'sennana'],
  ['1040', 'senyonjuu'], ['300', 'sannbyaku'], ['40', 'yonnjuu'], ['3000', 'sannzen'], ['10', 'jū'], ['9', 'kyū'], ['99', 'kyūjūkyū'], [String(TRILLION), 'itchō'], ['10001', 'ichimanichi'], ['10004', 'ichimanyon'], ['11000', 'ichimanissen'], ['12000', 'ichimannisen'],
  ['300000000', 'sanoku'], ['300000000', 'sannoku'], ['300000000', "san'oku"], ['300000000', 'さんoku'], ['300000000', 'SANOKU'],
  ['10000000', 'issenman'], ['10000000', 'senman'], [String(TRILLION), 'itchou'], [String(TRILLION), 'icchou'], [String(TRILLION), 'ittyou'], [String(TRILLION), 'いっちょう'],
])('%s can be typed as %s', (card, typed) => expect(isNumber(card, typed)).toBe(true));

test.each([
  ['3', 'sa'], ['3', ''], ['3', '3'], ['3', '三'], ['3', 'ni'], ['300', 'sanhyaku'], ['600', 'rokuhyaku'], ['3000', 'sansen'], ['100', 'ichihyaku'], ['10000', 'man'],
  ['400', 'shihyaku'], ['40000', 'shiman'], ['1002', 'sen'], [String(TRILLION), 'ichichou'],
])('%s is not %s', (card, typed) => expect(isNumber(card, typed)).toBe(false));

test.each([
  ['三百四十二', '342', true], ['三百四十二', '３４２', true], ['一万', '10,000', true], ['一万', '10、000', true], ['一万', '10 000', true], ['一兆', '1,000,000,000,000', true],
  ['三百四十二', '34', false], ['三百四十二', '0342', false], ['三百四十二', '3420', false], ['三', 'san', false], ['三', '三', false], ['三', '', false], ['三', '3.0', false], ['三', '3e0', false],
])('kanji %s with %s: %s', (card, typed, right) => expect(isNumber(card, typed)).toBe(right));

test('an answer longer than the server takes is never right', () => {
  const pad = (length: number) => '3'.padEnd(length, ' ');
  expect(isNumber('三', pad(LONGEST))).toBe(true);
  expect(isNumber('三', pad(LONGEST + 1))).toBe(false);
  expect(numbers.longest).toBe(LONGEST);
});

test('every number to 10,000 there and back, with the n written plainly', () => {
  for (let value = 1; value <= 10_000; value++) {
    const reading = readingOf(value).join('');
    const romaji = toRomaji(reading);
    const plain = romaji.replaceAll("n'", 'n');
    if (valueOf(kanji(value)) !== value || toReading(romaji) !== reading || toReading(plain) !== reading || !isNumber(String(value), plain) || !isNumber(kanji(value), String(value))) {
      expect.fail(`${value} ${kanji(value)} ${reading} ${plain} gave ${toReading(plain)}`);
    }
  }
});

test('large numbers there and back', () => {
  const deck = numbers.buildDeck({ seconds: null, kanji: true, limit: TRILLION, count: MOST_CARDS }, seeded(7));
  for (const card of deck) {
    const value = valueOf(card);
    expect(kanji(value)).toBe(card);
    const plain = toRomaji(readingOf(value).join('')).replaceAll("n'", 'n');
    expect(isNumber(String(value), plain), `${value} ${plain}`).toBe(true);
    // Even spelled out with spaces, it fits.
    expect(readingOf(value).map((piece) => toRomaji(piece)).join(' ').length).toBeLessThanOrEqual(LONGEST);
  }
});

test.each([
  ['s', 's'], ['senyon', 'せんよn'], ['sannb', 'さんb'], ['jū', 'じゅう'], ['sa', 'さ'], ['san', 'さn'], ['sann', 'さん'], ['sanb', 'さんb'], ['sanbyaku', 'さんびゃく'], ['sanoku', 'さんおく'], ['juun', 'じゅうn'], ['juuni', 'じゅうに'], ['itch', 'いcch'], ['itcho', 'いっちょ'], ['さん', 'さん'], ['', ''],
])('typing %s shows %s', (typed, shown) => expect(showReading(typed)).toBe(shown));

test.each([
  ['3', 'sann', true], ['99', 'kyūj', true], ['3', 'san', true], ['3', 'sanni', false], ['3', 'sanb', false], ['3', 'n', false], ['2', 'n', true], ['7', 'n', true], ['7', 'sh', true], ['1', 'i', true], ['1', 'ic', true],
  ['300', 'sanby', true], ['300', 'san', true], ['600', 'ropp', true], ['600', 'rop', true], ['10', 'j', true], ['10', 'ju', true], ['10', 'x', false], ['300000000', 'sano', true], ['342', 'sanbyakuyonj', true],
  ['三百', '30', true], ['三百', '3000', false], ['三百', '4', false],
])('after %s, "%s" could go on: %s', (card, typed, yes) => expect(continuesNumber(card, typed)).toBe(yes));

describe('decks', () => {
  const base: NumberSettings = { seconds: null, kanji: false, limit: 100, count: 20 };
  const sources = { seeded: seeded(), 'always 0': () => 0, 'always the middle': () => 0.5, 'always the top': () => 0.999999 };
  const cases = limits.flatMap((limit) => [1, 10, 20, 100, MOST_CARDS].flatMap((count) => Object.keys(sources).map((source) => ({ limit, count, source: source as keyof typeof sources }))));
  it.each(cases)('up to $limit, $count cards, $source', ({ limit, count, source }) => {
    const settings = { ...base, limit, count };
    const values = numbers.buildDeck(settings, sources[source]).map(valueOf);
    expect(values).toHaveLength(Math.min(limit, count));
    expect(numbers.deckSize(settings)).toBe(values.length);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(Number.isInteger(value) && value >= 1 && value <= limit).toBe(true);
      if (value > 10_000) expect(String(value).replaceAll('0', '').length).toBeLessThanOrEqual(3);
    }
  });
  it('spreads over every length', () => {
    const values = numbers.buildDeck({ ...base, limit: TRILLION, count: 24 }, seeded(3));
    const lengths = values.map((card) => card.length);
    for (let length = 1; length <= 11; length++) expect(lengths.filter((n) => n === length)).toHaveLength(2);
  });
  it('can deal the limit itself', () => {
    const random = seeded(11);
    const decks = Array.from({ length: 200 }, () => numbers.buildDeck({ ...base, limit: TRILLION, count: 50 }, random));
    expect(decks.some((deck) => deck.includes(String(TRILLION)))).toBe(true);
  });
  it('shows digits or kanji', () => {
    expect(numbers.buildDeck(base).some(isKanji)).toBe(false);
    expect(numbers.buildDeck({ ...base, kanji: true }).every(isKanji)).toBe(true);
  });
});

test('settings from outside are checked', () => {
  const good = numbers.defaults;
  expect(numbers.readSettings({ ...good, extra: 1 })).toEqual(good);
  expect(numbers.readSettings({ ...good, seconds: null, limit: 10, count: 50 })).toEqual({ ...good, seconds: null, limit: 10, count: 50 });
  for (const bad of [null, 7, {}, { ...good, seconds: 1 }, { ...good, kanji: 'yes' }, { ...good, limit: 1 }, { ...good, limit: 50 }, { ...good, limit: 1e13 }, { ...good, limit: '100' }, { ...good, count: 0 }, { ...good, count: 201 }, { ...good, count: 1.5 }, { ...good, count: null }]) {
    expect(numbers.readSettings(bad)).toBeNull();
  }
});
