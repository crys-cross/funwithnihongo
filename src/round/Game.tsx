import './round.css';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { BaseSettings, GameId } from '../../shared/games/types.ts';
import { useVisibleArea } from '../ui/useVisibleArea.ts';
import { Coop, type CoopGoal } from './Coop.tsx';
import { KitContext } from './kit.ts';
import { Modes } from './Modes.tsx';
import { wakeRaceServer } from './raceServer.ts';
import { loadSettings, saveSettings } from './settings.ts';
import { SettingsDialog } from './SettingsDialog.tsx';
import { Solo } from './Solo.tsx';
import { useGameKit } from './useGameKit.ts';
import { Preparing } from './Waiting.tsx';

type Props = {
  id: GameId;
  /** Room code from a join link, if the player followed one. */
  joinCode: string | null;
  /** The race moved to another stall. */
  onStall: (id: GameId) => void;
  onExit: () => void;
};
type Screen = { at: 'modes' } | { at: 'solo'; settings: BaseSettings; id: number } | { at: 'coop'; goal: CoopGoal; id: number };

/** A stall's game, from choosing solo or coop to its last result. A race can move it to another stall without closing it. */
export default function Game({ id: game, joinCode, onStall, onExit }: Props) {
  useVisibleArea();
  // It may have fallen asleep again since the site opened.
  useEffect(wakeRaceServer, []);
  const [screen, setScreen] = useState<Screen>(joinCode ? { at: 'coop', goal: { t: 'join', code: joinCode }, id: 0 } : { at: 'modes' });
  const [choosing, setChoosing] = useState<'solo' | 'coop' | null>(null);
  const { kit, failed, retry } = useGameKit(game);
  const toModes = () => {
    // Reloading after leaving mustn't join again.
    if (location.search) history.replaceState(null, '', '/');
    setScreen({ at: 'modes' });
  };

  // A race loads its own game, because the room decides which one that is.
  if (screen.at === 'coop') {
    return <Coop key={screen.id} goal={screen.goal} game={game} onStall={onStall} onExit={toModes} onNewRoom={() => { toModes(); setChoosing('coop'); }} />;
  }
  if (!kit) return <main className="round"><Preparing failed={failed} onRetry={retry} onLeave={onExit} /></main>;

  const begin = (mode: 'solo' | 'coop', settings: BaseSettings) => {
    saveSettings(kit, settings);
    const id = Date.now();
    // Render the round inside this tap, so phones let it open the keyboard.
    flushSync(() => {
      setChoosing(null);
      setScreen(mode === 'solo' ? { at: 'solo', settings, id } : { at: 'coop', goal: { t: 'create', settings }, id });
    });
    document.querySelector<HTMLInputElement>('.answer input')?.focus();
  };

  return (
    <KitContext value={kit}>
      {screen.at === 'solo'
        ? <Solo key={screen.id} settings={screen.settings} onStart={(s) => begin('solo', s)} onExit={toModes} />
        : <Modes onPick={setChoosing} onExit={onExit} />}
      {screen.at === 'modes' && choosing && (
        <SettingsDialog
          initial={loadSettings(kit)}
          action={choosing === 'solo' ? 'Start round' : 'Get the link'}
          onSubmit={(settings) => begin(choosing, settings)}
          onClose={() => setChoosing(null)}
        />
      )}
    </KitContext>
  );
}
