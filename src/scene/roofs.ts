import type { Color } from 'three';
import type { OpenGame } from '../games/registry.ts';
import { color, mix } from './theme.ts';

/** The colored stripes of each stall's roof. The others are always paper white. */
export const roofColors: Record<OpenGame['roof'], Color> = {
  persimmon: color.persimmon,
  dusk: mix(color.dusk, color.nightDeep, 0.1),
  lamp: color.lamp,
  teal: mix(color.current, color.nightDeep, 0.52),
};
