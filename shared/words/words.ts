import type { Script } from '../deck.ts';
import { lists } from './lists.ts';

export type Category = keyof typeof lists;
export const categories = Object.keys(lists) as Category[];

export type Word = {
  /** Its category and reading, which also names its picture. */
  id: string;
  category: Category;
  reading: string;
  /** Each way it's usually written. A loanword is only katakana. */
  forms: Partial<Record<Script, string>>;
  english: string[];
};

const isKatakana = (text: string) => /^[ァ-ヺー]+$/.test(text);

export const words: Word[] = categories.flatMap((category) => lists[category].trim().split('\n').map((line): Word => {
  const [japanese = '', english = ''] = line.split(' = ');
  const [reading = '', kanji] = japanese.split(' ');
  return {
    id: `${category}/${reading}`, category, reading,
    forms: isKatakana(reading) ? { katakana: reading } : { hiragana: reading, ...(kanji && { kanji }) },
    english: english.split(', '),
  };
}));
const byId = new Map(words.map((word) => [word.id, word]));

/** A card names a word and how it's written: "food/さかな:kanji". */
export const cardOf = (word: Word, script: Script) => `${word.id}:${script}`;
export function readCard(card: string): { word: Word; script: Script; text: string } | null {
  const [id = '', script = ''] = card.split(':');
  const word = byId.get(id);
  const text = word?.forms[script as Script];
  return word && text ? { word, script: script as Script, text } : null;
}

const tidy = (text: string) => text.normalize('NFKC').toLowerCase().trim().replace(/^((to|an?|the)\s+)+/, '').replace(/[^a-z]/g, '');
const plurals = (word: string) => [`${word}s`, `${word}es`, ...(word.endsWith('y') ? [`${word.slice(0, -1)}ies`] : [])];

const cache = new Map<string, string[]>();
function answers(word: Word): string[] {
  let list = cache.get(word.id);
  if (!list) {
    const plain = word.english.map(tidy);
    // Only things have plurals.
    const things = word.category !== 'actions' && word.category !== 'describing';
    list = [...new Set([...plain, ...(things ? plain.flatMap(plurals) : [])])];
    cache.set(word.id, list);
  }
  return list;
}

export function isMeaning(card: string, typed: string): boolean {
  const word = readCard(card)?.word;
  return Boolean(word && answers(word).includes(tidy(typed)));
}

/** True if `typed` could still become an answer for this card, like the "s" after "apple". */
export function continuesMeaning(card: string, typed: string): boolean {
  const word = readCard(card)?.word;
  const text = tidy(typed);
  return Boolean(word && text && answers(word).some((answer) => answer.startsWith(text)));
}
