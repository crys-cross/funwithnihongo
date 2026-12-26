import { useEffect, useMemo, useRef } from 'react';
import { useMotion } from '../../ui/useMotion.ts';
import { draw, pulls } from './crayon.ts';
import { pictureOf } from './pictures.ts';

/** Seconds to draw a picture. Quick enough to be a clue straight away. */
const TIME = 0.9;

/** A word's picture. With `live`, it's drawn while you watch. */
export function Drawing({ card, live = false }: { card: string; live?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useMotion();
  const picture = pictureOf(card);
  const list = useMemo(() => (picture ? pulls(picture) : []), [picture]);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const from = performance.now();
    let done = 0;
    let frame = 0;
    const upTo = () => (live && motion ? Math.min(list.length, Math.ceil(((performance.now() - from) / 1000 / TIME) * list.length)) : list.length);
    /** Draws what's new. A new size starts the sheet again. */
    const more = () => {
      const side = Math.round(el.clientWidth * Math.min(3, devicePixelRatio || 1));
      if (!side) return;
      if (el.width !== side) { el.width = el.height = side; done = 0; }
      const next = upTo();
      if (next > done) draw(ctx, list, side, done, next);
      done = next;
      cancelAnimationFrame(frame);
      if (done < list.length) frame = requestAnimationFrame(more);
    };
    ctx.clearRect(0, 0, el.width, el.height);
    const watch = new ResizeObserver(more);
    watch.observe(el);
    more();
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [list, live, motion]);
  return <canvas ref={canvas} className="drawing" aria-hidden="true" />;
}
