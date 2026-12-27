import { type FormEvent, useEffect, useRef, useState } from 'react';
import { SECONDS } from '../../shared/deck.ts';
import type { BaseSettings } from '../../shared/games/types.ts';
import { useKit } from './kit.ts';

type Time = { at: 'preset' | 'custom' | 'none'; preset: number; custom: string };

const PRESETS = [45, 60];

function toTime(seconds: number | null): Time {
  const preset = seconds !== null && PRESETS.includes(seconds);
  return { at: seconds === null ? 'none' : preset ? 'preset' : 'custom', preset: preset ? seconds : 60, custom: String(seconds ?? 90) };
}
const toSeconds = ({ at, preset, custom }: Time) => (at === 'none' ? null : at === 'preset' ? preset : /^\d+$/.test(custom.trim()) ? Number(custom) : NaN);

type Props = {
  title?: string;
  initial: BaseSettings;
  /** What the main button does, in its own words. */
  action: string;
  /** Why it can't be used right now. */
  blocked?: string | null;
  onSubmit: (settings: BaseSettings) => void;
  onClose: () => void;
};

export function SettingsDialog({ title = 'Set up the round', initial, action, blocked, onSubmit, onClose }: Props) {
  const { rules, options } = useKit();
  const dialog = useRef<HTMLDialogElement>(null);
  const [time, setTime] = useState(() => toTime(initial.seconds));
  const [draft, setDraft] = useState(() => options.toDraft(initial));
  useEffect(() => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, []);

  const settings = options.toSettings(draft, toSeconds(time));
  const timeError = settings.seconds !== null && !(settings.seconds >= SECONDS.min && settings.seconds <= SECONDS.max)
    ? `Type ${SECONDS.min} to ${SECONDS.max} seconds.` : null;
  const ready = rules.readSettings(settings);
  const size = ready ? rules.deckSize(ready) : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !blocked) onSubmit(ready);
  };

  return (
    <dialog ref={dialog} className="slip" aria-labelledby="settings-title" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <h2 id="settings-title">{title}</h2>

        <fieldset className="slip-row">
          <legend>Time</legend>
          <div className="chips">
            {PRESETS.map((seconds) => (
              <label key={seconds} className="chip">
                <input type="radio" name="time" checked={time.at === 'preset' && time.preset === seconds} onChange={() => setTime((t) => ({ ...t, at: 'preset', preset: seconds }))} />
                <span>{seconds} seconds</span>
              </label>
            ))}
            <label className="chip">
              <input type="radio" name="time" checked={time.at === 'custom'} onChange={() => setTime((t) => ({ ...t, at: 'custom' }))} />
              <span>Custom</span>
            </label>
            <label className="chip">
              <input type="radio" name="time" checked={time.at === 'none'} onChange={() => setTime((t) => ({ ...t, at: 'none' }))} />
              <span>No limit</span>
            </label>
          </div>
          {time.at === 'custom' && (
            <label className="amount">
              <input inputMode="numeric" value={time.custom} aria-invalid={Boolean(timeError)} onChange={(e) => setTime((t) => ({ ...t, custom: e.target.value }))} /> seconds
            </label>
          )}
          {timeError && <p className="slip-error" role="alert">{timeError}</p>}
        </fieldset>

        <options.Fields draft={draft} settings={settings} change={setDraft} />

        <div className="slip-actions">
          <p role="status">{blocked ?? options.nothing(settings) ?? (ready ? `${size} ${size === 1 ? 'card' : 'cards'} in the deck` : 'Fix the number above.')}</p>
          <button type="button" className="ink-button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="lantern-button" disabled={!ready || Boolean(blocked)}>{action}</button>
        </div>
      </form>
    </dialog>
  );
}
