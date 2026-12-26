import { useEffect, useRef } from 'react';

type Disposable = { dispose: () => void };

/** Frees GPU memory when a part of the scene goes away. Fiber only does this for what it made itself. */
export function useDispose(owned: () => Iterable<Disposable>) {
  const latest = useRef(owned);
  latest.current = owned;
  useEffect(() => () => { for (const thing of latest.current()) thing.dispose(); }, []);
}
