import { games } from '../games/registry.ts';

export const SPACING = 5.4;
export const stallX = (index: number) => index * SPACING;
export const street = { from: 0, to: stallX(games.length - 1), middle: stallX((games.length - 1) / 2) };
