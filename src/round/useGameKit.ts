import { useCallback, useEffect, useState } from 'react';
import type { GameId } from '../../shared/games/types.ts';
import { openGames } from '../games/registry.ts';
import type { Kit } from './kit.ts';

const here = new Map<GameId, Kit>();

async function load(id: GameId, forRace: boolean) {
  const kit = here.get(id) ?? await openGames.find((game) => game.id === id)!.loadKit();
  here.set(id, kit);
  // A race can change its settings at any time, so it needs everything the game could use.
  if (forRace) await kit.prepare?.(null);
  return kit;
}

/** A game's code, and for a race its data too. `kit` is null until all of it is here, and it's never another game's. */
export function useGameKit(id: GameId | null, forRace = false) {
  const [result, setResult] = useState<{ id: GameId; kit: Kit | null } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!id) return;
    let wanted = true;
    load(id, forRace).then((kit) => { if (wanted) setResult({ id, kit }); }, () => { if (wanted) setResult({ id, kit: null }); });
    return () => { wanted = false; };
  }, [id, forRace, tries]);
  const retry = useCallback(() => { setResult(null); setTries((n) => n + 1); }, []);
  const mine = result?.id === id ? result : null;
  // Straight away if it's already here, so a phone can open its keyboard within the tap.
  const kit = mine?.kit ?? (id && !forRace ? here.get(id) ?? null : null);
  return { kit, failed: !kit && mine !== null, retry };
}
