import type { GameId } from '../../shared/games/types.ts';
import type { Kit } from '../round/kit.ts';

export type OpenGame = {
  open: true;
  id: GameId;
  /** English name, used in menus. */
  name: string;
  /** Japanese stall sign, and its reading in small kana above. */
  sign: string;
  reading: string;
  blurb: string;
  /** Rows of five characters shown on the LED curtain. */
  cloth: string[];
  /** The roof's stripes, and seven things on the counter: characters, or crayon drawings. */
  roof: 'persimmon' | 'dusk' | 'lamp' | 'teal';
  wares: string[];
  /** Fetches the game's own code. */
  loadKit: () => Promise<Kit>;
};
/** What gives away that something is going on behind the shutter. */
export type Tease = 'light' | 'hammer' | 'peek';
export type ClosedGame = { open: false; id: string; tease: Tease };
export type Game = OpenGame | ClosedGame;

/** Every stall on the street, in order. To add a game, replace a closed stall with an open one. */
export const games: Game[] = [
  {
    open: true,
    id: 'flashcards',
    name: 'Flashcards',
    sign: '文字屋',
    reading: 'もじや',
    blurb: 'Read the character, type how it sounds.',
    roof: 'persimmon',
    wares: ['か', 'ネ', '山', 'め', 'ト', '火', 'ゆ'],
    cloth: ['あいうえお', 'カキクケコ', '日月火水木'],
    loadKit: () => import('./flashcards/index.tsx').then((game) => game.default),
  },
  {
    open: true,
    id: 'brush',
    name: 'Brushwork',
    sign: '筆屋',
    reading: 'ふでや',
    blurb: 'See how it sounds, write the character.',
    roof: 'dusk',
    wares: ['永', '和', '夢', '花', '風', '月', '心'],
    cloth: ['いろはにほ', 'へとちりぬ', '永字八法筆'],
    loadKit: () => import('./brush/index.tsx').then((game) => game.default),
  },
  {
    open: true,
    id: 'words',
    name: 'Crayon Words',
    sign: '言葉屋',
    reading: 'ことばや',
    blurb: 'Read the word, type the English.',
    roof: 'lamp',
    // Small, so they don't have to wait for the game to load.
    wares: [
      'B red 50 30 80 34 80 62 50 86 20 62 20 34\nl brn*2 50 30 54 12\nB grn 56 20 72 10 80 18',
      'P org 20 12 44 30 22 48\nP org 80 12 56 30 78 48\nB org/brn 20 40 50 26 80 40 78 72 50 86 22 72\nd blk*3 38 52 62 52',
      'C yel/org 50 50 24\nl org*2 50 6 50 16\nl org*2 50 84 50 94\nl org*2 6 50 16 50\nl org*2 84 50 94 50',
      'B blu 14 50 40 28 70 46 70 56 40 74\nP blu 68 50 92 30 92 72\nd wht*3 32 46',
      'R yel/brn 22 46 56 40\nP red 12 48 50 14 88 48\nR brn 42 62 16 24',
      'l grn*3 50 50 50 94\nC pnk/red 50 22 13\nC pnk/red 32 38 13\nC pnk/red 68 38 13\nC pnk/red 50 52 13\nC yel/org 50 38 9',
      'B red 10 66 26 46 40 30 64 30 78 48 92 66\nC blk 28 72 10\nC blk 72 72 10',
    ],
    cloth: ['ことばの絵', 'たべものや', '犬猫山川花'],
    loadKit: () => import('./words/index.tsx').then((game) => game.default),
  },
  {
    open: true,
    id: 'numbers',
    name: 'Lucky Numbers',
    sign: '算盤屋',
    reading: 'そろばんや',
    blurb: 'Type numbers in Japanese.',
    roof: 'teal',
    wares: ['一', '三', '五', '七', '百', '千', '万'],
    cloth: ['一二三四五', '六七八九十', '百千万億兆'],
    loadKit: () => import('./numbers/index.tsx').then((game) => game.default),
  },
  { open: false, id: 'soon-3', tease: 'peek' },
];

export const openGames = games.filter((game) => game.open);
