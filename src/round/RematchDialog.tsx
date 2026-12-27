import { useEffect, useRef, useState } from 'react';
import type { BaseSettings, GameId } from '../../shared/games/types.ts';
import { openGames } from '../games/registry.ts';
import { KitContext } from './kit.ts';
import { loadSettings, saveSettings } from './settings.ts';
import { SettingsDialog } from './SettingsDialog.tsx';
import { useGameKit } from './useGameKit.ts';

type Props = {
  current: GameId;
  /** The race just played, for another round of the same. */
  settings: BaseSettings;
  online: boolean;
  /** Asks the server. This stays open until the room changes, so a lost message can be sent again. */
  onRace: (game: GameId, settings: BaseSettings) => void;
  onClose: () => void;
};

/** Player 1 picks the next race: the same again, or another stall. */
export function RematchDialog({ current, settings, online, onRace, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<GameId | null>(null);
  const { kit, failed, retry } = useGameKit(picked);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const blocked = online ? null : 'Reconnecting… You can start once you’re back.';
  const name = (id: GameId | null) => openGames.find((game) => game.id === id)?.name;

  const pick = (id: GameId) => {
    if (id === current) return onRace(id, settings);
    if (id === picked && failed) return retry();
    setPicked(id);
  };

  return (
    <>
      <dialog ref={dialog} className="slip" aria-labelledby="rematch-title" onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <h2 id="rematch-title">Pick a stall</h2>
        <ul className="stalls">
          {openGames.map((game) => (
            <li key={game.id}>
              <button className="stall-pick" aria-current={game.id === current || undefined} disabled={!online} onClick={() => pick(game.id)}>
                <span className="stall-sign" lang="ja" aria-hidden="true">{game.sign}</span>
                <span><strong>{game.name}</strong> <small>{game.id === current ? 'Same settings again.' : game.blurb}</small></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="slip-actions">
          <p role="status">{blocked ?? (failed ? `${name(picked)} didn’t load. Check your internet connection, then press it again.` : picked && !kit ? `Setting up ${name(picked)}…` : null)}</p>
          <button className="ink-button" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
      {kit && (
        <KitContext value={kit}>
          <SettingsDialog
            key={kit.id} title={`Set up ${name(kit.id)}`} initial={loadSettings(kit)} action="Start race" blocked={blocked}
            onSubmit={(chosen) => { saveSettings(kit, chosen); onRace(kit.id, chosen); }}
            onClose={() => setPicked(null)}
          />
        </KitContext>
      )}
    </>
  );
}
