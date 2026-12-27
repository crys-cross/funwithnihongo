import { toHiragana, toRomaji } from 'wanakana';
import { scriptOf } from './deck.ts';
import kanjiData from './kanji.json' with { type: 'json' };

type Row = [on: string, kun: string, meaning: string];
const kanji = new Map(Object.values(kanjiData).flatMap((set) => Object.entries(set) as unknown as [string, Row][]));

/** Pairs that sound the same count as the same: ぢ and じ, づ and ず, を and お. */
const fold = (kana: string) => kana.replaceAll('ぢ', 'じ').replaceAll('づ', 'ず').replaceAll('を', 'お');
const toKana = (text: string) => fold(toHiragana(text));

const tidy = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s.-]/g, '').replaceAll('’', "'");

/** た.べる gives た and たべる. A hyphen only marks a prefix or suffix. */
const kunForms = (kun: string) => {
  const [stem = '', rest] = kun.replaceAll('-', '').split('.');
  return rest ? [stem, stem + rest] : [stem];
};

/** Readings that end in a small っ only exist inside longer words, so nobody could type them alone. */
const onForms = (on: string) => on.replaceAll('-', '').split(' ').filter((kana) => kana && !kana.endsWith('っ'));

const cache = new Map<string, string[]>();
function readings(char: string): string[] {
  let list = cache.get(char);
  if (!list) {
    const row = kanji.get(char);
    const raw = row ? [...onForms(row[0]), ...row[1].split(' ').flatMap(kunForms)] : [char];
    list = [...new Set(raw.filter(Boolean).map(toKana))];
    cache.set(char, list);
  }
  return list;
}

/** ō can stand for おう or おお, and ē for えい or ええ, so try each. */
function spellings(text: string): string[] {
  const long: Record<string, string[]> = { ā: ['aa'], ī: ['ii'], ū: ['uu'], ē: ['ei', 'ee'], ō: ['ou', 'oo'] };
  let results = [text];
  for (const [mark, options] of Object.entries(long)) {
    if (text.includes(mark)) results = results.flatMap((r) => options.map((o) => r.replaceAll(mark, o)));
  }
  return results;
}

export function isCorrect(char: string, typed: string): boolean {
  const text = tidy(typed);
  if (!text) return false;
  const accepted = readings(char);
  return spellings(text).some((s) => accepted.includes(toKana(s))) || (accepted.includes('ん') && text === 'nn');
}

/** The other common romaji spelling: si for shi, tu for tsu, zya for ja. */
export const kunrei = (romaji: string) => romaji
  .replaceAll('shi', 'si').replaceAll('chi', 'ti').replaceAll('tsu', 'tu').replaceAll('fu', 'hu').replaceAll('ji', 'zi')
  .replace(/sh(?=[auo])/g, 'sy').replace(/ch(?=[auo])/g, 'ty').replace(/j(?=[auo])/g, 'zy');

/**
 * True if `typed` could still become a reading of this card.
 * "ta" clears 食, and the "beru" of someone typing "taberu" shouldn't land on the next card.
 */
export function continuesReading(char: string, typed: string): boolean {
  const options = spellings(tidy(typed));
  return readings(char).some((kana) => {
    const romaji = toRomaji(kana);
    const whole = [kana, romaji, kunrei(romaji), ...(kana.endsWith('ん') ? [`${romaji}n`] : [])];
    return options.some((text) => whole.some((reading) => reading.startsWith(text)));
  });
}

export type Reveal = { answers: { kana: string; romaji: string }[]; meaning: string | null };

/** What to show for a card once it's answered, or when the player asks for help. */
export function reveal(char: string): Reveal {
  const row = kanji.get(char);
  if (!row || scriptOf(char) !== 'kanji') return { answers: [{ kana: char, romaji: toRomaji(char) }], meaning: null };
  const on = onForms(row[0]).slice(0, 2);
  const kun = row[1].split(' ').filter(Boolean).map((k) => k.replaceAll('-', '').replace('.', '')).slice(0, 2);
  const answers = [...new Set([...on, ...kun])].map((kana) => ({ kana, romaji: toRomaji(kana) }));
  return { answers, meaning: row[2] };
}
