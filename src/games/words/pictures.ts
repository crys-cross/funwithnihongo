import type { WordSettings } from '../../../shared/games/words.ts';
import { categories, type Category, readCard } from '../../../shared/words/words.ts';
import { type Crayon, read } from './crayon.ts';

const files: Record<Category, () => Promise<{ default: Record<string, string> }>> = {
  food: () => import('./pictures/food.ts'),
  actions: () => import('./pictures/actions.ts'),
  animals: () => import('./pictures/animals.ts'),
  home: () => import('./pictures/home.ts'),
  body: () => import('./pictures/body.ts'),
  nature: () => import('./pictures/nature.ts'),
  town: () => import('./pictures/town.ts'),
  describing: () => import('./pictures/describing.ts'),
};
const pictures = new Map<string, string>();
const loaded = new Map<Category, Promise<void>>();
const here = new Set<Category>();

function load(category: Category) {
  let drawings = loaded.get(category);
  if (!drawings) {
    drawings = files[category]().then((file) => { for (const [reading, picture] of Object.entries(file.default)) pictures.set(`${category}/${reading}`, picture); here.add(category); });
    loaded.set(category, drawings);
    // Try again next time.
    drawings.catch(() => loaded.delete(category));
  }
  return drawings;
}

/** Fetches the drawings a round needs. A race can change its settings at any time, so it gets all of them. */
const needed = (settings: WordSettings | null) => categories.filter((category) => !settings || settings.categories[category].on);
export const picturesReady = (settings: WordSettings | null) => needed(settings).every((category) => here.has(category));
export async function loadPictures(settings: WordSettings | null) {
  await Promise.all(needed(settings).map(load));
}

export const pictureOf = (card: string) => pictures.get(readCard(card)?.word.id ?? '');

const NEUTRAL: Crayon[] = ['wht', 'gry', 'blk', 'tan', 'brn'];
/** The two brightest crayons in a picture, the first used most. */
export function colorsOf(card: string): Crayon[] {
  const picture = pictureOf(card);
  if (!picture) return [];
  const used = new Map<Crayon, number>();
  for (const { filled, fill, points } of read(picture)) {
    if (NEUTRAL.includes(fill)) continue;
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    const area = filled ? (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) : 30;
    used.set(fill, (used.get(fill) ?? 0) + area);
  }
  return [...used].toSorted((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name);
}
