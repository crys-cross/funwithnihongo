import { type ComponentType, lazy } from 'react';

export type GameProps = {
  /** Room code from a join link, if the player followed one. */
  joinCode: string | null;
  onExit: () => void;
};

export type OpenGame = {
  open: true;
  id: string;
  /** English name, used in menus. */
  name: string;
  /** Japanese stall sign, and its reading in small kana above. */
  sign: string;
  reading: string;
  blurb: string;
  /** Rows of five characters shown on the LED curtain. */
  cloth: string[];
  Component: ComponentType<GameProps>;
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
    cloth: ['あいうえお', 'カキクケコ', '日月火水木'],
    Component: lazy(() => import('./flashcards/index.tsx')),
  },
  { open: false, id: 'soon-1', tease: 'light' },
  { open: false, id: 'soon-2', tease: 'hammer' },
  { open: false, id: 'soon-3', tease: 'peek' },
];
