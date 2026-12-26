import type { Crayon } from '../crayon.ts';

type Mood = 'smile' | 'open' | 'sad' | 'flat' | 'asleep' | 'angry' | 'oh';
type Pose = { shirt?: Crayon; legs?: [string, string]; arms?: [string, string]; mood?: Mood; hair?: Crayon; look?: number };

/** The child who acts out the words. The head is at x, y. Arms and legs are points on the sheet. */
export function kid(x: number, y: number, { shirt = 'red', legs, arms, mood = 'smile', hair = 'brn', look = 0 }: Pose = {}): string {
  const [left, right] = legs ?? [`${x - 5} ${y + 34} ${x - 6} ${y + 56} ${x - 11} ${y + 57}`, `${x + 5} ${y + 34} ${x + 6} ${y + 56} ${x + 11} ${y + 57}`];
  const [one, two] = arms ?? [`${x - 7} ${y + 16} ${x - 16} ${y + 32}`, `${x + 7} ${y + 16} ${x + 16} ${y + 32}`];
  const e = x + look;
  const mouth: Record<Mood, string> = {
    smile: `s red ${e - 4} ${y + 4} ${e} ${y + 7} ${e + 4} ${y + 4}`,
    open: `E red ${e} ${y + 6} 3.5 3`,
    oh: `c red ${e} ${y + 6} 2`,
    sad: `s red ${e - 4} ${y + 7} ${e} ${y + 4} ${e + 4} ${y + 7}`,
    flat: `l red ${e - 3} ${y + 6} ${e + 3} ${y + 6}`,
    asleep: `c red ${e} ${y + 6} 1.5`,
    angry: `s red ${e - 4} ${y + 8} ${e} ${y + 5} ${e + 4} ${y + 8}`,
  };
  const eyes = mood === 'asleep' ? `s blk ${e - 7} ${y} ${e - 5} ${y + 1.5} ${e - 3} ${y}\ns blk ${e + 3} ${y} ${e + 5} ${y + 1.5} ${e + 7} ${y}` : `d blk*1.3 ${e - 5} ${y} ${e + 5} ${y}`;
  return [
    `l blu*3 ${left}`, `l blu*3 ${right}`,
    `B ${shirt} ${x - 7} ${y + 12} ${x + 7} ${y + 12} ${x + 10} ${y + 34} ${x} ${y + 37} ${x - 10} ${y + 34}`,
    `l tan*2.6 ${one}`, `l tan*2.6 ${two}`,
    `C tan/brn ${x} ${y} 12`,
    `B ${hair} ${x - 12} ${y - 1} ${x - 11} ${y - 10} ${x} ${y - 15} ${x + 11} ${y - 10} ${x + 12} ${y - 1} ${x + 6} ${y - 7} ${x - 5} ${y - 6}`,
    eyes, mouth[mood],
    ...(mood === 'angry' ? [`l blk ${e - 9} ${y - 5} ${e - 3} ${y - 3}`, `l blk ${e + 9} ${y - 5} ${e + 3} ${y - 3}`] : []),
  ].join('\n');
}
