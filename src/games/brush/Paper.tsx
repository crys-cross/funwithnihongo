import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { encode, judge, type Point } from '../../../shared/ink.ts';
import type { InputProps } from '../../round/kit.ts';
import { cue } from '../../scene/cues.ts';
import { color, css, mix } from '../../scene/theme.ts';
import { play } from '../../sound.ts';
import { useMotion } from '../../ui/useMotion.ts';
import { cellsOf, type Drawn, drawOrder, ink, lengthOf, modelStrokes } from './brushwork.ts';
import { promptOf } from './prompt.ts';
import { useSheet } from './useSheet.ts';

/** How long the brush rests before a drawing that doesn't match gets a hint. */
const PAUSE = 1300;

/** Light enough to write over. */
const FAINT = mix(color.paper, color.dusk, 0.26).getStyle();

/** The last right answer's own strokes, for its firework. */
let written: Point[][] = [];
export const lastWritten = () => written;

/** A sheet to write on. The card is answered as soon as the drawing is right. */
export function Paper({ card, ready, helped, onCorrect, onHelp }: InputProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useMotion();
  // Drawn in shares of the sheet's height from its middle, so a turned phone keeps the ink.
  const [strokes, setStrokes] = useState<Drawn[]>([]);
  const current = useRef<{ id: number; stroke: Drawn; at: number } | null>(null);
  const [hint, setHint] = useState('');
  /** A right answer lights up and lifts off the paper. */
  const glow = useRef<HTMLCanvasElement>(null);
  const lift = (all: Drawn[]) => {
    const [from, to] = [canvas.current!, glow.current!];
    to.width = from.clientWidth;
    to.height = from.clientHeight;
    const ctx = to.getContext('2d')!;
    ctx.fillStyle = css.lamp;
    ctx.shadowColor = css.persimmon;
    ctx.shadowBlur = 14;
    for (const stroke of all) ink(ctx, stroke.map(({ x, y, wide }) => ({ x: x * to.height + to.width / 2, y: y * to.height + to.height / 2, wide })), to.height * 0.062, true);
    if (!motion) return;
    to.getAnimations().forEach((old) => old.cancel());
    to.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateY(-14%) scale(0.92)', offset: 0.45 }, { opacity: 0, transform: 'translateY(-62%) scale(0.5)' }], { duration: 760, easing: 'cubic-bezier(0.4, 0, 0.7, 0.4)' });
  };
  const traced = useRef(0);
  const needed = card ? modelStrokes(card, 1, 1).length : 0;

  const { redraw } = useSheet(canvas, (ctx, width, height) => {
    // Practice paper: a faint cross in each square.
    ctx.strokeStyle = `${css.dusk}55`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    for (const { x, y, side } of cellsOf(card ?? ' ', width, height)) {
      const half = side * 0.44;
      ctx.beginPath();
      ctx.moveTo(x - half, y); ctx.lineTo(x + half, y);
      ctx.moveTo(x, y - half); ctx.lineTo(x, y + half);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (card && helped) {
      drawOrder(ctx, modelStrokes(card, width, height), traced.current, {
        size: height * 0.055, ink: FAINT, now: css.persimmon, number: css.paper, paper: css.dusk,
      });
    }
    ctx.fillStyle = css.nightDeep;
    const place = (stroke: Drawn) => stroke.map(({ x, y, wide }) => ({ x: x * height + width / 2, y: y * height + height / 2, wide }));
    for (const stroke of strokes) ink(ctx, place(stroke), height * 0.062, true);
    if (current.current) ink(ctx, place(current.current.stroke), height * 0.062, false);
  });

  // A new card is a new sheet.
  useEffect(() => {
    current.current = null;
    setStrokes([]);
    setHint('');
  }, [card]);

  // So does a stroke that was still being drawn when the round stopped.
  useEffect(() => { if (!ready) { current.current = null; redraw(); } }, [ready, redraw]);

  // Shown answers are written out in order, then stay to be traced.
  useEffect(() => {
    if (!helped || !card) return;
    const length = lengthOf(modelStrokes(card, 1, 1));
    if (!motion) { traced.current = Infinity; redraw(); return; }
    const from = performance.now();
    let frame = 0;
    const tick = () => {
      traced.current = (performance.now() - from) / 1000;
      redraw();
      if (traced.current < length) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [helped, card, motion, redraw]);

  useEffect(() => {
    if (!strokes.length || !ready || !card) return;
    const timer = setTimeout(() => {
      if (current.current) return;
      const count = `${needed} ${needed === 1 ? 'stroke' : 'strokes'}`;
      setHint(strokes.length === needed ? 'Not quite. Undo a stroke or clear the sheet.' : `This one has ${count}. You’ve drawn ${strokes.length}.`);
      // Still writing isn't a mistake.
      if (strokes.length < needed) return;
      play('wrong');
      cue({ kind: 'moment', what: 'wrong' });
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [strokes, ready, card, needed]);

  const spot = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: (event.clientX - box.left - box.width / 2) / box.height, y: (event.clientY - box.top - box.height / 2) / box.height };
  };

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!ready || !card || current.current || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    current.current = { id: event.pointerId, stroke: [{ ...spot(event), wide: 0.8 }], at: event.timeStamp };
    setHint('');
    redraw();
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const { current: now } = current;
    if (now?.id !== event.pointerId) return;
    // Fast fingers move several times between frames.
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length ? steps : [event.nativeEvent]) {
      const before = now.stroke.at(-1)!;
      const { x, y } = spot(step);
      const far = Math.hypot(x - before.x, y - before.y);
      if (far < 0.004) continue;
      const speed = far / Math.max(1, step.timeStamp - now.at);
      const wide = event.pointerType === 'pen' && step.pressure ? 0.45 + step.pressure * 0.9 : 1.1 - Math.min(0.6, speed * 110);
      now.stroke.push({ x, y, wide: before.wide + (wide - before.wide) * 0.3 });
      now.at = step.timeStamp;
    }
    redraw();
  };
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    const { current: now } = current;
    if (now?.id !== event.pointerId) return;
    current.current = null;
    const all = [...strokes, now.stroke];
    setStrokes(all);
    if (!ready || !card) return;
    const lines = all.map((stroke) => stroke.map(({ x, y }): Point => [x, y]));
    const drawing = encode(lines);
    if (judge(card, drawing) === 'wrong') return;
    written = lines;
    lift(all);
    onCorrect(drawing);
  };
  // The system took the finger away, for a gesture or a call: that stroke never happened.
  const cancel = (event: PointerEvent<HTMLCanvasElement>) => {
    if (current.current?.id !== event.pointerId) return;
    current.current = null;
    redraw();
  };

  const change = (next: Drawn[]) => { current.current = null; setStrokes(next); setHint(''); };
  return (
    <div className="answer writing">
      <canvas
        ref={canvas} role="img"
        aria-label={card ? `Writing paper. Draw ${promptOf(card).title} in ${promptOf(card).script}.` : 'Writing paper'}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
      />
      <canvas ref={glow} className="writing-glow" aria-hidden="true" />
      <p className="writing-hint" role="status">{hint}</p>
      <div className="writing-tools">
        <button type="button" className="plain-button" disabled={!strokes.length} onClick={() => change(strokes.slice(0, -1))}>Undo</button>
        <button type="button" className="plain-button" disabled={!strokes.length} onClick={() => change([])}>Clear</button>
        <button type="button" className="plain-button" disabled={!ready || helped || !card} onClick={() => { change([]); onHelp(); }}>Show answer</button>
      </div>
    </div>
  );
}
