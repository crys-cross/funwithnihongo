import { useCallback, useEffect, useState } from 'react';
import type { BaseSettings } from '../../shared/games/types.ts';
import { useKit } from './kit.ts';

/** Gets a round's data. The clock waits for 'ready'. */
export function usePrepared(settings: BaseSettings | null) {
  const { prepare, prepared } = useKit();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(() => (!prepare || prepared?.(settings) ? 'ready' : 'loading'));
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!prepare) return;
    let here = true;
    prepare(settings).then(() => { if (here) setState('ready'); }, () => { if (here) setState('failed'); });
    return () => { here = false; };
  }, [prepare, settings, tries]);
  const retry = useCallback(() => { setState('loading'); setTries((n) => n + 1); }, []);
  return { state, retry };
}
