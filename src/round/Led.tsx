import { useEffect, useState } from 'react';

const DOTS = 16;
const FONT = `${DOTS}px "DotGothic16"`;

/** Which of the 16x16 lights are on for a character, read from the pixel font. */
function lights(char: string): [x: number, y: number][] {
  const ctx = Object.assign(document.createElement('canvas'), { width: DOTS, height: DOTS }).getContext('2d', { willReadFrequently: true })!;
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, DOTS / 2, DOTS / 2);
  const { data } = ctx.getImageData(0, 0, DOTS, DOTS);
  return Array.from({ length: DOTS * DOTS }, (_, i): [number, number] => [i % DOTS, Math.floor(i / DOTS)]).filter((_, i) => data[i * 4 + 3]! > 127);
}

/** One character in lights. Decoration only: say what it means in text beside it. */
export function Led({ char }: { char: string }) {
  const [on, setOn] = useState<[number, number][]>([]);
  useEffect(() => {
    let current = true;
    void document.fonts.load(FONT, char).then(() => { if (current) setOn(lights(char)); }, () => {});
    return () => { current = false; };
  }, [char]);
  return (
    <svg className="led" viewBox={`0 0 ${DOTS} ${DOTS}`} aria-hidden="true">
      {on.map(([x, y]) => <circle key={`${x}-${y}`} cx={x + 0.5} cy={y + 0.5} r="0.44" />)}
    </svg>
  );
}
