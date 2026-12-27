import { games } from '../games/registry.ts';
import { BAY } from './paintSpec.ts';

export const SPACING = BAY;
export const stallX = (index: number) => index * SPACING;
export const street = { from: 0, to: stallX(games.length - 1), middle: stallX((games.length - 1) / 2) };
