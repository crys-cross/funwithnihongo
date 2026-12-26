import { cue, type Spot, type Tint } from '../../scene/cues.ts';
import type { Box } from './openSky.ts';

/** Reads where things really are on the page. */
export const middle = (box: Box): Spot => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

/** The card as it lies when nothing is animating it. */
export function cardIn(space: Element): Box {
  const card = space.querySelector<HTMLElement>('.card')!;
  const { x, y } = middle(space.getBoundingClientRect());
  return { left: x - card.offsetWidth / 2, right: x + card.offsetWidth / 2, top: y - card.offsetHeight / 2, bottom: y + card.offsetHeight / 2 };
}

export const boxesOf = (root: ParentNode, selector: string): Box[] => [...root.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());

/** Calls back once these have changed size and settled. A phone keyboard slides, so it changes them many times. */
export function whenResized(elements: Element[], act: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sizes = () => elements.map((el) => `${el.clientWidth}x${el.clientHeight}`).join();
  let before = sizes();
  const watch = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = sizes();
      if (now !== before) act();
      before = now;
    }, 150);
  });
  for (const el of elements) watch.observe(el);
  return () => { watch.disconnect(); clearTimeout(timer); };
}

/** Ends a round in the sky. The big character opens in the room above the results' title. */
export function finale(tint: Tint) {
  const title = document.querySelector<HTMLElement>('.results h1');
  if (!title) return;
  const view = title.closest('.round')!.getBoundingClientRect();
  // The title is still growing into place, so measure from its middle.
  const room = middle(title.getBoundingClientRect()).y - title.offsetHeight / 2 - view.top;
  const radius = Math.min(Math.max(room * 0.42, 34), view.height * 0.13);
  // On narrow screens, left of the sound and fullscreen buttons.
  const x = view.left + view.width * (view.width < 600 ? 0.32 : 0.5);
  cue({ kind: 'finale', tint, at: { x, y: view.top + Math.max(room / 2, radius + 6) }, radius });
}
