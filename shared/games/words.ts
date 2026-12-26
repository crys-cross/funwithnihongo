import { SECONDS, type Script, scripts, shuffle, whole } from '../deck.ts';
import { cardOf, categories, type Category, isMeaning, type Word, words } from '../words/words.ts';
import type { BaseSettings, Rules } from './types.ts';

export type WordSettings = BaseSettings & {
  /** Which writing may appear. A word with two allowed forms gets one of them at random. */
  scripts: Record<Script, boolean>;
  /** How many words to draw from each category. null means all of them. */
  categories: Record<Category, { on: boolean; count: number | null }>;
};

const every = <T>(value: (category: Category) => T) => Object.fromEntries(categories.map((c) => [c, value(c)])) as Record<Category, T>;

const formsOf = (word: Word, settings: Pick<WordSettings, 'scripts'>) => scripts.filter((script) => settings.scripts[script] && word.forms[script]);
/** The words in a category that can be shown in the writing that's ticked. */
export const wordsIn = (settings: Pick<WordSettings, 'scripts'>, category: Category) => words.filter((word) => word.category === category && formsOf(word, settings).length > 0);

const take = (settings: WordSettings, category: Category) => {
  const { on, count } = settings.categories[category];
  return on ? Math.min(count ?? Infinity, wordsIn(settings, category).length) : 0;
};

export const wordRules: Rules<WordSettings> = {
  defaults: {
    seconds: 60,
    scripts: { hiragana: true, katakana: true, kanji: false },
    categories: every((category) => ({ on: category === 'food', count: null })),
  },
  deckSize: (settings) => categories.reduce((sum, category) => sum + take(settings, category), 0),
  readSettings(input) {
    if (typeof input !== 'object' || input === null) return null;
    const raw = input as { seconds?: unknown; scripts?: Record<string, unknown>; categories?: Record<string, { on?: unknown; count?: unknown } | null> };
    if (raw.seconds !== null && !whole(raw.seconds, SECONDS.min, SECONDS.max)) return null;
    if (typeof raw.scripts !== 'object' || raw.scripts === null || typeof raw.categories !== 'object' || raw.categories === null) return null;
    const settings: WordSettings = { seconds: raw.seconds, scripts: { hiragana: false, katakana: false, kanji: false }, categories: every(() => ({ on: false, count: null })) };
    for (const script of scripts) {
      const on = raw.scripts[script];
      if (typeof on !== 'boolean') return null;
      settings.scripts[script] = on;
    }
    for (const category of categories) {
      const part = raw.categories[category];
      if (typeof part !== 'object' || part === null || typeof part.on !== 'boolean') return null;
      if (!part.on) continue;
      const most = wordsIn(settings, category).length;
      // A category with nothing in the ticked writing adds nothing, whatever its box says.
      if (part.count !== null && !(most === 0 || whole(part.count, 1, most))) return null;
      settings.categories[category] = { on: true, count: most === 0 ? null : part.count as number | null };
    }
    return this.deckSize(settings) > 0 ? settings : null;
  },
  buildDeck(settings, random = Math.random) {
    const picked = categories.flatMap((category) => shuffle(wordsIn(settings, category), random).slice(0, take(settings, category)));
    return shuffle(picked, random).map((word) => {
      const forms = formsOf(word, settings);
      return cardOf(word, forms[Math.floor(random() * forms.length)]!);
    });
  },
  isCorrect: isMeaning,
  longest: 64,
};
