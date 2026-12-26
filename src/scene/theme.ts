import { Color } from 'three';

/** Reads the design tokens so the 3D scene and the page share one palette. */
const styles = getComputedStyle(document.documentElement);
const token = (name: string) => styles.getPropertyValue(name).trim();

export const css = {
  night: token('--night'),
  nightDeep: token('--night-deep'),
  dusk: token('--dusk'),
  lamp: token('--lamp'),
  paper: token('--paper'),
  persimmon: token('--persimmon'),
  current: token('--current'),
};

export const color = Object.fromEntries(
  Object.entries(css).map(([name, value]) => [name, new Color(value)]),
) as Record<keyof typeof css, Color>;

export const mix = (a: Color, b: Color, amount: number) => a.clone().lerp(b, amount);
