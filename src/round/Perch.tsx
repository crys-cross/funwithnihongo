import { useLayoutEffect, useRef } from 'react';
import { claimSeat, type Seat } from '../scene/cues.ts';
import { builds } from '../scene/keepers.ts';
import { useKit } from './kit.ts';
import { boxesOf, cardIn } from './layout.ts';
import { perchOn } from './perch.ts';

/** Keeps the stall cat on an element's edge while the page around it changes. */
export function usePerch(measure: () => Seat | null) {
  const latest = useRef(measure);
  const again = useRef(() => {});
  useLayoutEffect(() => {
    const seat = claimSeat();
    let frame = 0;
    let before = '';
    // One frame later, so a phone keyboard's new page size is already in place.
    const look = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = latest.current();
        const now = JSON.stringify(next);
        if (now === before) return;
        before = now;
        seat.move(next);
      });
    };
    again.current = look;
    look();
    const watch = new ResizeObserver(look);
    for (const el of document.querySelectorAll('.round, .round > *, .results > *')) watch.observe(el);
    window.addEventListener('scroll', look, { capture: true, passive: true });
    window.visualViewport?.addEventListener('scroll', look);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener('scroll', look, { capture: true });
      window.visualViewport?.removeEventListener('scroll', look);
      seat.leave();
    };
  }, []);
  // New text can move things without resizing them.
  useLayoutEffect(() => { latest.current = measure; again.current(); });
}

/** The room kept free for the cat at the end of the row above the answer box. */
export function Perch() {
  const { id } = useKit();
  const slot = useRef<HTMLSpanElement>(null);
  usePerch(() => {
    const round = slot.current!.closest('.round')!;
    const view = round.getBoundingClientRect();
    const answer = round.querySelector('.answer')?.getBoundingClientRect();
    if (!answer) return null;
    const { left, right } = slot.current!.getBoundingClientRect();
    const avoid = [...[...round.querySelectorAll('.card-space')].map(cardIn), ...boxesOf(round, '.board-score, .lantern-string, .round-bar, .show-answer-dot, .is-hinting .show-answer-bubble'), ...boxesOf(document, '.corner')];
    return perchOn([
      { left, right, top: view.top, bottom: answer.top },
      // Beside the answer box, on the bottom edge of the page, when there's nothing but sky there.
      { left: right + 12, right: Math.min(right + 140, view.right - 8), top: view.top, bottom: view.bottom },
    ], view, avoid, builds[id]);
  });
  return <span className="perch" ref={slot} aria-hidden="true" />;
}
