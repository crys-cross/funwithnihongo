import './brush.css';
import { useState } from 'react';
import { scriptOf, type Settings } from '../../../shared/deck.ts';
import { brush } from '../../../shared/games/brush.ts';
import { judge, resample } from '../../../shared/ink.ts';
import { Game } from '../../round/Game.tsx';
import type { Kit } from '../../round/kit.ts';
import { scriptOptions } from '../../round/scriptOptions.tsx';
import type { GameProps } from '../registry.ts';
import { loadStrokes } from './packs.ts';
import { lastWritten, Paper } from './Paper.tsx';
import { promptOf } from './prompt.ts';
import { StrokeOrder } from './StrokeOrder.tsx';

function Reviewed({ card }: { card: string }) {
  const [open, setOpen] = useState(false);
  const { title } = promptOf(card);
  return (
    <>
      <button className="reviewed" onClick={() => setOpen(true)} aria-label={`See how to write ${card}, ${title}`}>
        <b lang="ja">{card}</b><span>{title}</span>
      </button>
      {open && <StrokeOrder card={card} onClose={() => setOpen(false)} />}
    </>
  );
}

const kit: Kit<Settings, ReturnType<typeof scriptOptions.toDraft>> = {
  id: 'brush',
  rules: brush,
  prepare: loadStrokes,
  Face({ card }) {
    const { title, readings } = promptOf(card);
    return <div className={`prompt${readings ? ' is-wordy' : ''}`}><strong>{title}</strong>{readings && <span lang="ja">{readings}</span>}</div>;
  },
  Note: ({ card, answer }) => (answer ? <span className="card-answer" lang="ja">{card}</span> : <span className="card-script">{scriptOf(card)}</span>),
  Input: Paper,
  Said({ card }) {
    const { title } = promptOf(card);
    return <><b lang="ja">{card}</b> {title}</>;
  },
  wordy: () => false,
  answer: (card) => card,
  Reviewed,
  outOfOrder: (card, ink) => judge(card, ink) === 'out-of-order',
  sparks() {
    // Every stroke the player wrote, as evenly spaced sparks around the middle.
    const strokes = lastWritten();
    const all = strokes.flat();
    const [left, right] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
    const [top, bottom] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
    const half = Math.max(right - left, bottom - top) / 2 || 1;
    const length = (line: (typeof strokes)[number]) => line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0), 0);
    const total = strokes.reduce((sum, line) => sum + length(line), 0) || 1;
    return strokes.flatMap((line) => resample(line, Math.max(3, Math.round((length(line) / total) * 110))))
      .map(([x, y]) => ({ x: (x - (left + right) / 2) / half, y: ((top + bottom) / 2 - y) / half }));
  },
  options: scriptOptions,
};

export default function Brushwork(props: GameProps) {
  return <Game kit={kit as unknown as Kit} {...props} />;
}
