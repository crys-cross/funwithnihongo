import { type CSSProperties, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { reveal } from '../../../shared/answers.ts';
import { scriptOf } from '../../../shared/deck.ts';
import type { Progress } from '../../../shared/round.ts';
import { cue, type Spot, type Tint } from '../../scene/cues.ts';
import { play } from '../../sound.ts';
import { LANTERNS, sizeOf, strings } from './lanternString.ts';
import { boxesOf, cardIn, middle, whenResized } from './layout.ts';
import { type Box, burstSpot, restingSpots } from './openSky.ts';

/** Ten lanterns, one per card cleared. A full string floats off into the sky and a new one takes its place. */
function LanternString({ done, total, sync, ref }: { done: number; total: number; sync: number; ref: Ref<HTMLDivElement> }) {
  const { filled, lit, size } = strings(done, total);
  // Strings that were full before this board appeared, or while the player was away, are long gone.
  const [start, setStart] = useState({ sync, gone: filled });
  if (start.sync !== sync) setStart({ sync, gone: filled });
  const { gone } = start;
  const hanging = [
    ...(filled > gone ? [{ n: filled - 1, lit: LANTERNS, size: sizeOf(filled - 1, total), full: true }] : []),
    ...(size > 0 ? [{ n: filled, lit, size, full: false }] : []),
  ];
  return (
    <div className="lantern-string" role="img" aria-label={`${done} of ${total} cards done`} ref={ref}>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1Q50 13 100 1" /></svg>
      {hanging.map((string) => (
        <div key={string.n} className={`lanterns${string.full ? ' is-full' : string.n > gone ? ' is-new' : ''}`}>
          {Array.from({ length: string.size }, (_, i) => {
            const t = (i + 0.5) / LANTERNS;
            return (
              <i
                key={i} data-card={string.n * LANTERNS + i} className={i < string.lit ? 'lit' : ''}
                style={{ '--at': `${t * 100}%`, '--drop': 4 * t * (1 - t), '--n': i } as CSSProperties}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The part of the screen this board may fill with lanterns: all of it alone, its own side in a race. */
function skyOf(board: HTMLElement, view: Box): Box {
  const box = board.getBoundingClientRect();
  if (!board.closest('.is-race')) return view;
  const left = box.left - view.left;
  const right = view.right - box.right;
  return { top: Math.min(box.top, view.bottom), bottom: box.bottom, left: left <= right + 1 ? view.left : box.left, right: right <= left + 1 ? view.right : box.right };
}

const viewOf = (board: HTMLElement): Box => board.closest('.round')!.getBoundingClientRect();

/** Everything sky lanterns should keep clear of, with the stall cat's place up to its full height. */
const obstacles = (card: Box): Box[] => [
  card, ...boxesOf(document, '.round-bar, .lantern-string, .board-score, .last-card, .answer'),
  ...boxesOf(document, '.perch').map(({ left, right, bottom }) => ({ left, right, bottom, top: bottom - 150 })),
];

type Leaving = { char: string; index: number; to: Spot };

type Props = {
  deck: string[];
  progress: Progress;
  tint: Tint;
  /** Which side this player's fireworks open on. Alone, they take turns. */
  side?: -1 | 1;
  /** The other player's board: smaller, and it never shows readings. */
  rival?: boolean;
  label?: string;
  note?: string | null;
  running: boolean;
  /** In a race, changes when this device catches up after being away. */
  sync?: number;
};

/** One player's card, lantern string and score. */
export function Board({ deck, progress, tint, side, rival = false, label, note, running, sync = 0 }: Props) {
  const { index, score, helped } = progress;
  const char = deck[index];
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const board = useRef<HTMLElement>(null);
  const space = useRef<HTMLDivElement>(null);
  const string = useRef<HTMLDivElement>(null);
  const before = useRef({ sync, index });

  // A right answer: the card turns into a spark for its lantern, and a firework opens in the clear sky.
  useLayoutEffect(() => {
    const { index: from, sync: synced } = before.current;
    before.current = { sync, index };
    // Cards cleared while this device was away aren't happening now.
    if (index <= from || synced !== sync) return;
    const view = viewOf(board.current!);
    const card = cardIn(space.current!);
    const centre = middle(card);
    const lantern = string.current!.querySelector(`[data-card="${index - 1}"]`);
    const goal = lantern ? middle(lantern.getBoundingClientRect()) : { x: centre.x, y: view.top };
    setLeaving({ char: deck[index - 1]!, index: index - 1, to: { x: goal.x - centre.x, y: goal.y - centre.y } });
    cue({ kind: 'burst', tint, ...burstSpot(card, view, side ?? (index % 2 ? -1 : 1)) });
    cue({ kind: 'moment', what: rival ? 'rival' : 'right' });

    const { filled } = strings(index, deck.length);
    if (filled === strings(from, deck.length).filled) return;
    const full = [...string.current!.querySelectorAll('.is-full i')].map((el) => el.getBoundingClientRect());
    if (!full.length) return;
    cue({
      kind: 'release', tint, size: full[0]!.width,
      from: full.map(middle),
      to: restingSpots(full.length, (filled - 1) * LANTERNS + (rival ? 5 : 0), skyOf(board.current!, view), obstacles(card)),
    });
    if (!rival) play('full');
  }, [index, deck, tint, side, rival, sync]);

  // A keyboard closing or a phone turning moves the card, so this player's sky lanterns move out of its way.
  const settle = useRef(() => {});
  settle.current = () => {
    const { filled } = strings(index, deck.length);
    if (filled) cue({ kind: 'scatter', tint, to: restingSpots(filled * LANTERNS, rival ? 5 : 0, skyOf(board.current!, viewOf(board.current!)), obstacles(cardIn(space.current!))) });
  };
  useEffect(() => whenResized([board.current!.closest('.round')!], () => settle.current()), []);

  useEffect(() => { if (helped && !rival) cue({ kind: 'moment', what: 'help' }); }, [helped, rival]);

  const answer = char && helped && !rival ? reveal(char) : null;
  return (
    <section ref={board} className={`board tint-${tint}${rival ? ' is-rival' : ''}`} aria-label={label ?? 'Your card'}>
      <LanternString ref={string} done={index} total={deck.length} sync={sync} />
      <div className="card-space" ref={space}>
        {running && char && (
          <div key={index} className="card">
            <b lang="ja" data-length={char.length}>{char}</b>
            {answer
              ? <span className="card-answer">{answer.answers.map((a) => a.romaji).join(', ')}</span>
              : <span className="card-script">{scriptOf(char)}</span>}
          </div>
        )}
        {(!running || !char) && <div className="card is-done">{running && <><b lang="ja">完</b><span className="card-script">deck cleared</span></>}</div>}
        {leaving && (
          <div key={`gone-${leaving.index}`} className="leaving" aria-hidden="true" style={{ '--x': `${leaving.to.x}px`, '--y': `${leaving.to.y}px` } as CSSProperties}>
            <div className="card is-leaving"><b lang="ja" data-length={leaving.char.length}>{leaving.char}</b></div>
            <span className="spark"><i /></span>
          </div>
        )}
      </div>
      <p className="board-score">
        {label && <span className="board-label">{label}</span>}
        <strong key={score}>{score}</strong>
        <span>{note ?? `of ${deck.length}`}</span>
      </p>
    </section>
  );
}
