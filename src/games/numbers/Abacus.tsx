import type { CSSProperties } from 'react';

const STEP = 11;
const TALL = 62;
const BAR = 21;

/**
 * A soroban showing a number: one bead worth five above the bar, four worth one below.
 * The beads slide into place when it appears.
 */
export function Abacus({ value, rods }: { value: number; rods: number }) {
  const digits = String(value).padStart(rods, '0').slice(-rods);
  const wide = rods * STEP + 6;
  return (
    <svg className="abacus" viewBox={`0 0 ${wide} ${TALL}`} aria-hidden="true">
      {[...digits].map((char, rod) => {
        const digit = Number(char);
        const x = 3 + (rod + 0.5) * STEP;
        const bead = (y: number, slide: number, key: number | string) => (
          <path
            key={key} className={slide ? 'bead is-counted' : 'bead'} d={`M${x - 4.8} ${y}l2.6 -3.4h4.4l2.6 3.4l-2.6 3.4h-4.4z`}
            style={slide ? { '--slide': `${slide}px`, '--rod': rods - rod } as CSSProperties : undefined}
          />
        );
        return (
          <g key={rod}>
            <path className="rod" d={`M${x} 3V${TALL - 3}`} />
            {bead(7.5, digit >= 5 ? 8 : 0, 'five')}
            {[0, 1, 2, 3].map((n) => bead(34 + n * 7, n < digit % 5 ? -7.5 : 0, n))}
          </g>
        );
      })}
      <path className="frame" d={`M1.5 1.5H${wide - 1.5}V${TALL - 1.5}H1.5ZM2 ${BAR}H${wide - 2}`} />
      {/* Dots on every fourth rod, where 万, 億 and 兆 begin. */}
      {Array.from({ length: Math.ceil(rods / 4) }, (_, i) => <circle key={i} className="dot" cx={3 + (rods - i * 4 - 0.5) * STEP} cy={BAR} r={1.1} />)}
    </svg>
  );
}
