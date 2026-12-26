import { type FormEvent, useEffect, useRef, useState } from 'react';
import { deckSize, type Level, pool, readSettings, type Script, SECONDS, scripts, type Settings } from '../../../shared/deck.ts';

type Draft = {
  time: 'preset' | 'custom' | 'none';
  preset: number;
  custom: string;
  parts: Record<Script, { on: boolean; all: boolean; count: string }>;
  basic: { hiragana: boolean; katakana: boolean };
  level: Level;
};

const PRESETS = [45, 60];
const names: Record<Script, { name: string; sample: string }> = {
  hiragana: { name: 'Hiragana', sample: 'あ' },
  katakana: { name: 'Katakana', sample: 'ア' },
  kanji: { name: 'Kanji', sample: '日' },
};

function toDraft(s: Settings): Draft {
  const preset = s.seconds !== null && PRESETS.includes(s.seconds);
  const part = (script: Script) => ({ on: s[script].on, all: s[script].count === null, count: String(s[script].count ?? 10) });
  return {
    time: s.seconds === null ? 'none' : preset ? 'preset' : 'custom',
    preset: preset ? s.seconds! : 60,
    custom: String(s.seconds ?? 90),
    parts: { hiragana: part('hiragana'), katakana: part('katakana'), kanji: part('kanji') },
    basic: { hiragana: s.hiragana.basic, katakana: s.katakana.basic },
    level: s.kanji.level,
  };
}

const number = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : NaN);

function toSettings(d: Draft): Settings {
  const part = (script: Script) => ({ on: d.parts[script].on, count: d.parts[script].all ? null : number(d.parts[script].count) });
  return {
    seconds: d.time === 'none' ? null : d.time === 'preset' ? d.preset : number(d.custom),
    hiragana: { ...part('hiragana'), basic: d.basic.hiragana },
    katakana: { ...part('katakana'), basic: d.basic.katakana },
    kanji: { ...part('kanji'), level: d.level },
  };
}

type Props = {
  initial: Settings;
  /** What the main button does, in its own words. */
  action: string;
  onSubmit: (settings: Settings) => void;
  onClose: () => void;
};

export function SettingsDialog({ initial, action, onSubmit, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => toDraft(initial));
  useEffect(() => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, []);

  const settings = toSettings(draft);
  const limit = (script: Script) => pool(settings, script).length;
  const setPart = (script: Script, change: Partial<Draft['parts'][Script]>) =>
    setDraft((d) => ({ ...d, parts: { ...d.parts, [script]: { ...d.parts[script], ...change } } }));

  const countError = (script: Script) => {
    const { on, count } = settings[script];
    return on && count !== null && !(count >= 1 && count <= limit(script)) ? `Type a number from 1 to ${limit(script)}.` : null;
  };
  const timeError = settings.seconds !== null && !(settings.seconds >= SECONDS.min && settings.seconds <= SECONDS.max)
    ? `Type ${SECONDS.min} to ${SECONDS.max} seconds.` : null;
  const nothing = !scripts.some((s) => settings[s].on);
  const ready = readSettings(settings);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) onSubmit(ready);
  };

  return (
    <dialog ref={dialog} className="slip" aria-labelledby="settings-title" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <h2 id="settings-title">Set up the round</h2>

        <fieldset className="slip-row">
          <legend>Time</legend>
          <div className="chips">
            {PRESETS.map((seconds) => (
              <label key={seconds} className="chip">
                <input type="radio" name="time" checked={draft.time === 'preset' && draft.preset === seconds} onChange={() => setDraft((d) => ({ ...d, time: 'preset', preset: seconds }))} />
                <span>{seconds} seconds</span>
              </label>
            ))}
            <label className="chip">
              <input type="radio" name="time" checked={draft.time === 'custom'} onChange={() => setDraft((d) => ({ ...d, time: 'custom' }))} />
              <span>Custom</span>
            </label>
            <label className="chip">
              <input type="radio" name="time" checked={draft.time === 'none'} onChange={() => setDraft((d) => ({ ...d, time: 'none' }))} />
              <span>No limit</span>
            </label>
          </div>
          {draft.time === 'custom' && (
            <label className="amount">
              <input inputMode="numeric" value={draft.custom} aria-invalid={Boolean(timeError)} onChange={(e) => setDraft((d) => ({ ...d, custom: e.target.value }))} /> seconds
            </label>
          )}
          {timeError && <p className="slip-error" role="alert">{timeError}</p>}
        </fieldset>

        {scripts.map((script) => {
          const part = draft.parts[script];
          const error = countError(script);
          return (
            <fieldset key={script} className="slip-row">
              <legend className="visually-hidden">{names[script].name}</legend>
              <label className="script">
                <input type="checkbox" checked={part.on} onChange={(e) => setPart(script, { on: e.target.checked })} />
                <span className="script-sample" lang="ja" aria-hidden="true">{names[script].sample}</span>
                <span>{names[script].name}</span>
              </label>
              {part.on && (
                <div className="script-options">
                  {script === 'kanji' ? (
                    <label className="amount">
                      Level
                      <select value={draft.level} onChange={(e) => setDraft((d) => ({ ...d, level: Number(e.target.value) as Level }))}>
                        {([5, 4, 3, 2, 1] as Level[]).map((level) => (
                          <option key={level} value={level}>
                            N{level} ({pool({ ...settings, kanji: { ...settings.kanji, level } }, 'kanji').length} kanji)
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="tick">
                      <input type="checkbox" checked={!draft.basic[script]} onChange={(e) => { const basic = !e.target.checked; setDraft((d) => ({ ...d, basic: { ...d.basic, [script]: basic } })); }} />
                      <span>Include <span lang="ja">{script === 'hiragana' ? 'が, ぱ and きゃ' : 'ガ, パ and キャ'}</span></span>
                    </label>
                  )}
                  <div className="chips">
                    <label className="chip">
                      <input type="radio" name={`${script}-count`} checked={part.all} onChange={() => setPart(script, { all: true })} />
                      <span>All {limit(script)}</span>
                    </label>
                    <label className="chip">
                      <input type="radio" name={`${script}-count`} checked={!part.all} onChange={() => setPart(script, { all: false })} />
                      <span>Pick a number</span>
                    </label>
                    {!part.all && (
                      <label className="amount">
                        <input inputMode="numeric" value={part.count} aria-invalid={Boolean(error)} aria-label={`Number of ${script} cards`} onChange={(e) => setPart(script, { count: e.target.value })} /> cards
                      </label>
                    )}
                  </div>
                  {error && <p className="slip-error" role="alert">{error}</p>}
                </div>
              )}
            </fieldset>
          );
        })}

        <div className="slip-actions">
          <p role="status">{nothing ? 'Tick at least one script.' : ready ? `${deckSize(ready)} ${deckSize(ready) === 1 ? 'card' : 'cards'} in the deck` : 'Fix the number above.'}</p>
          <button type="button" className="ink-button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="lantern-button" disabled={!ready}>{action}</button>
        </div>
      </form>
    </dialog>
  );
}
