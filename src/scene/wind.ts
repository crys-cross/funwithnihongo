import { Vector2 } from 'three';

/** A gust now and then, sweeping along the street from left to right. Everything that hangs feels the same one. */
const EVERY = 15;
const SPEED = 13;
const WIDTH = 4.5;
const roll = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

/** Where the gust is along the street, and how strong. */
export function gustAt(time: number) {
  const turn = Math.floor(time / EVERY);
  // Up to four seconds late, so it never feels like a clock.
  const since = time - turn * EVERY - 2 - roll(turn) * 4;
  return { front: -40 + since * SPEED, strength: 0.65 + 0.35 * roll(turn + 0.5) };
}

/** How hard it's blowing here, from 0 to 1. */
export const blowing = ({ front, strength }: { front: number; strength: number }, x: number) =>
  strength * Math.exp(-(((x - front) / WIDTH) ** 2));

/** This moment's gust, for shaders and for anything placed by hand: x is where, y is how strong. */
export const wind = { value: new Vector2(-1000, 0) };
export const windHere = (x: number) => blowing({ front: wind.value.x, strength: wind.value.y }, x);
export const windGlsl = /* glsl */ `
  uniform vec2 wind;
  float windHere(float x) { float d = (x - wind.x) / ${WIDTH.toFixed(1)}; return wind.y * exp(-d * d); }`;
