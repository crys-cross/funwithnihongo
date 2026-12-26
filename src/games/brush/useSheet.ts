import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/** A canvas that stays sharp and is redrawn when its size changes. Returns its size and a function to draw it again. */
export function useSheet(canvas: RefObject<HTMLCanvasElement | null>, draw: Draw) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const latest = useRef(draw);
  latest.current = draw;
  const redraw = useRef(() => {
    const el = canvas.current;
    if (!el?.clientWidth) return;
    const sharp = Math.min(3, devicePixelRatio || 1);
    const [w, h] = [Math.round(el.clientWidth * sharp), Math.round(el.clientHeight * sharp)];
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const ctx = el.getContext('2d')!;
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    ctx.clearRect(0, 0, el.clientWidth, el.clientHeight);
    latest.current(ctx, el.clientWidth, el.clientHeight);
  });
  useLayoutEffect(() => {
    const el = canvas.current!;
    const measure = () => { setSize({ width: el.clientWidth, height: el.clientHeight }); redraw.current(); };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, [canvas]);
  useEffect(() => { redraw.current(); });
  return { ...size, redraw: redraw.current };
}
