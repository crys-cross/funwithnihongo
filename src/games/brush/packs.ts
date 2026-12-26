import type { Settings } from '../../../shared/deck.ts';
import { addPack, type Pack } from '../../../shared/ink.ts';

const files = {
  kana: () => import('../../../shared/strokes/kana.json'),
  5: () => import('../../../shared/strokes/n5.json'),
  4: () => import('../../../shared/strokes/n4.json'),
  3: () => import('../../../shared/strokes/n3.json'),
  2: () => import('../../../shared/strokes/n2.json'),
  1: () => import('../../../shared/strokes/n1.json'),
};
type Name = keyof typeof files;
const loaded = new Map<Name, Promise<void>>();

function load(name: Name) {
  let pack = loaded.get(name);
  if (!pack) {
    pack = files[name]().then((file) => addPack(file.default as unknown as Pack));
    loaded.set(name, pack);
    // Try again next time.
    pack.catch(() => loaded.delete(name));
  }
  return pack;
}

/** Fetches the strokes a round needs. A race can change its settings at any time, so it gets all of them. */
export async function loadStrokes(settings: Settings | null) {
  const names: Name[] = !settings
    ? ['kana', 5, 4, 3, 2, 1]
    : [...(settings.hiragana.on || settings.katakana.on ? ['kana' as const] : []), ...(settings.kanji.on ? [settings.kanji.level] : [])];
  await Promise.all(names.map(load));
}
