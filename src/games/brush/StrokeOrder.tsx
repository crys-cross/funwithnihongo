import { useEffect, useRef, useState } from 'react';
import { css } from '../../scene/theme.ts';
import { useMotion } from '../../ui/useMotion.ts';
import { drawOrder, lengthOf, modelStrokes } from './brushwork.ts';
import { promptOf } from './prompt.ts';
import { useSheet } from './useSheet.ts';

/** Shows how a character is written, one stroke at a time. */
export function StrokeOrder({ card, onClose }: { card: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useMotion();
  const [run, setRun] = useState(0);
  const time = useRef(motion ? 0 : Infinity);
  const { redraw } = useSheet(canvas, (ctx, width, height) => {
    drawOrder(ctx, modelStrokes(card, width, height), time.current, { size: height * 0.055, ink: css.nightDeep, now: css.persimmon, number: css.paper, paper: css.dusk });
  });
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!motion) { time.current = Infinity; redraw(); return; }
    const from = performance.now();
    let frame = 0;
    const tick = () => {
      time.current = (performance.now() - from) / 1000;
      redraw();
      if (time.current < lengthOf(modelStrokes(card, 1, 1))) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [run, motion, card, redraw]);
  const { title, readings } = promptOf(card);
  const count = modelStrokes(card, 1, 1).length;
  return (
    <dialog ref={dialog} className="slip stroke-order" aria-labelledby="stroke-title" onClose={onClose}>
      <h2 id="stroke-title"><span lang="ja">{card}</span></h2>
      <p>{title}{readings && <> <span lang="ja">{readings}</span></>}</p>
      <canvas ref={canvas} role="img" aria-label={`${card} in ${count} ${count === 1 ? 'stroke' : 'strokes'}, numbered in order`} />
      <div className="slip-actions">
        {motion && <button className="ink-button" onClick={() => setRun(run + 1)}>Watch again</button>}
        <button className="lantern-button" onClick={() => dialog.current?.close()}>Close</button>
      </div>
    </dialog>
  );
}
