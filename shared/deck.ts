import { hiragana, katakana } from './kana.ts';
import kanjiData from './kanji.json' with { type: 'json' };

export type Script = 'hiragana' | 'katakana' | 'kanji';
export type Level = 1 | 2 | 3 | 4 | 5;
/** How many cards to draw from a script. null means all of them. */
type Count = number | null;

export type Settings = {
  /** Length of the whole round. null means no limit. */
  seconds: number | null;
  hiragana: { on: boolean; count: Count; basic: boolean };
  katakana: { on: boolean; count: Count; basic: boolean };
  kanji: { on: boolean; count: Count; level: Level };
};

export const SECONDS = { min: 10, max: 3600 };
export const scripts: Script[] = ['hiragana', 'katakana', 'kanji'];

export const defaultSettings: Settings = {
  seconds: 60,
  hiragana: { on: true, count: null, basic: true },
  katakana: { on: false, count: null, basic: true },
  kanji: { on: false, count: 10, level: 5 },
};

const levels = Object.fromEntries(Object.entries(kanjiData).map(([level, set]) => [level, Object.keys(set)])) as Record<Level, string[]>;

export function pool(settings: Settings, script: Script): string[] {
  if (script === 'kanji') return levels[settings.kanji.level];
  const set = script === 'hiragana' ? hiragana : katakana;
  return settings[script].basic ? set.basic : set.all;
}

export function scriptOf(char: string): Script {
  const code = char.charCodeAt(0);
  if (code >= 0x3041 && code <= 0x3096) return 'hiragana';
  return code >= 0x30a1 && code <= 0x30fa ? 'katakana' : 'kanji';
}

export function deckSize(settings: Settings): number {
  return scripts.reduce((sum, s) => sum + (settings[s].on ? Math.min(settings[s].count ?? Infinity, pool(settings, s).length) : 0), 0);
}

export const whole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** Rebuilds settings from untrusted input, or returns null if they can't start a round. */
export function readSettings(input: unknown): Settings | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, Record<string, unknown> | number | null | undefined>;
  const { seconds } = raw;
  if (seconds !== null && !whole(seconds, SECONDS.min, SECONDS.max)) return null;
  const settings = structuredClone(defaultSettings);
  settings.seconds = seconds;
  for (const script of scripts) {
    const part = raw[script];
    if (typeof part !== 'object' || part === null || typeof part.on !== 'boolean') return null;
    if (script === 'kanji') {
      if (!whole(part.level, 1, 5)) return null;
      settings.kanji.level = part.level as Level;
    } else {
      if (typeof part.basic !== 'boolean') return null;
      settings[script].basic = part.basic;
    }
    settings[script].on = part.on;
    // A script that's off can't block the round, whatever number was left in its box.
    if (!part.on) continue;
    if (part.count !== null && !whole(part.count, 1, pool(settings, script).length)) return null;
    settings[script].count = part.count;
  }
  return deckSize(settings) > 0 ? settings : null;
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** One shuffled deck with no repeats. */
export function buildDeck(settings: Settings, random: () => number = Math.random): string[] {
  const picked = scripts.flatMap((script) =>
    settings[script].on ? shuffle(pool(settings, script), random).slice(0, settings[script].count ?? undefined) : []);
  return shuffle(picked, random);
}
