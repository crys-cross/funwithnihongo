import './flashcards.css';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { Settings } from '../../../shared/deck.ts';
import { useVisibleArea } from '../../ui/useVisibleArea.ts';
import type { GameProps } from '../registry.ts';
import { Coop, type CoopGoal } from './Coop.tsx';
import { Modes } from './Modes.tsx';
import { loadSettings, saveSettings } from './settings.ts';
import { SettingsDialog } from './SettingsDialog.tsx';
import { Solo } from './Solo.tsx';

type Screen = { at: 'modes' } | { at: 'solo'; settings: Settings; id: number } | { at: 'coop'; goal: CoopGoal; id: number };

export default function Flashcards({ joinCode, onExit }: GameProps) {
  useVisibleArea();
  const [screen, setScreen] = useState<Screen>(joinCode ? { at: 'coop', goal: { t: 'join', code: joinCode }, id: 0 } : { at: 'modes' });
  const [choosing, setChoosing] = useState<'solo' | 'coop' | null>(null);
  const toModes = () => setScreen({ at: 'modes' });

  const begin = (mode: 'solo' | 'coop', settings: Settings) => {
    saveSettings(settings);
    const id = Date.now();
    // Render the round inside this tap, so phones let it open the keyboard.
    flushSync(() => {
      setChoosing(null);
      setScreen(mode === 'solo' ? { at: 'solo', settings, id } : { at: 'coop', goal: { t: 'create', settings }, id });
    });
    document.querySelector<HTMLInputElement>('.answer input')?.focus();
  };

  if (screen.at === 'solo') return <Solo key={screen.id} settings={screen.settings} onStart={(s) => begin('solo', s)} onExit={toModes} />;
  if (screen.at === 'coop') return <Coop key={screen.id} goal={screen.goal} onExit={toModes} onNewRoom={() => { toModes(); setChoosing('coop'); }} />;
  return (
    <>
      <Modes onPick={setChoosing} onExit={onExit} />
      {choosing && (
        <SettingsDialog
          initial={loadSettings()}
          action={choosing === 'solo' ? 'Start round' : 'Get the link'}
          onSubmit={(settings) => begin(choosing, settings)}
          onClose={() => setChoosing(null)}
        />
      )}
    </>
  );
}
