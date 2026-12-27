import { useCallback, useEffect, useState } from 'react';

/** How long a player can sit still before the button says what it does. */
export const HINT_MS = 5000;

/** Calls `show` when nothing has happened for a while, and again when something does. */
export function idleHint(show: (on: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let on = false;
  const set = (next: boolean) => { if (next !== on) { on = next; show(next); } };
  const stop = () => { clearTimeout(timer); set(false); };
  return { stop, restart: () => { stop(); timer = setTimeout(() => set(true), HINT_MS); } };
}

/** `waiting` is whether the player could ask for this card's answer right now. */
export function useAnswerHint(index: number, waiting: boolean) {
  const [hinting, setHinting] = useState(false);
  const [hint] = useState(() => idleHint(setHinting));
  useEffect(() => {
    if (waiting) hint.restart();
    return hint.stop;
  }, [hint, index, waiting]);
  const touch = useCallback(() => { if (waiting) hint.restart(); }, [hint, waiting]);
  return { hinting, touch };
}
