import { type Level, pool, type Script, scripts, type Settings } from '../../shared/deck.ts';
import type { Kit } from './kit.ts';

type Draft = {
  parts: Record<Script, { on: boolean; all: boolean; count: string }>;
  basic: { hiragana: boolean; katakana: boolean };
  level: Level;
};

const names: Record<Script, { name: string; sample: string }> = {
  hiragana: { name: 'Hiragana', sample: 'あ' },
  katakana: { name: 'Katakana', sample: 'ア' },
  kanji: { name: 'Kanji', sample: '日' },
};

const number = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : NaN);

function Fields({ draft, settings, change }: { draft: Draft; settings: Settings; change: (update: (draft: Draft) => Draft) => void }) {
  const limit = (script: Script) => pool(settings, script).length;
  const setPart = (script: Script, part: Partial<Draft['parts'][Script]>) =>
    change((d) => ({ ...d, parts: { ...d.parts, [script]: { ...d.parts[script], ...part } } }));
  const countError = (script: Script) => {
    const { on, count } = settings[script];
    return on && count !== null && !(count >= 1 && count <= limit(script)) ? `Type a number from 1 to ${limit(script)}.` : null;
  };
  return (
    <>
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
                    <select value={draft.level} onChange={(e) => change((d) => ({ ...d, level: Number(e.target.value) as Level }))}>
                      {([5, 4, 3, 2, 1] as Level[]).map((level) => (
                        <option key={level} value={level}>
                          N{level} ({pool({ ...settings, kanji: { ...settings.kanji, level } }, 'kanji').length} kanji)
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="tick">
                    <input type="checkbox" checked={!draft.basic[script]} onChange={(e) => { const basic = !e.target.checked; change((d) => ({ ...d, basic: { ...d.basic, [script]: basic } })); }} />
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
    </>
  );
}

/** Which characters to play with: the settings of every game about single characters. */
export const scriptOptions: Kit<Settings, Draft>['options'] = {
  toDraft(s) {
    const part = (script: Script) => ({ on: s[script].on, all: s[script].count === null, count: String(s[script].count ?? 10) });
    return {
      parts: { hiragana: part('hiragana'), katakana: part('katakana'), kanji: part('kanji') },
      basic: { hiragana: s.hiragana.basic, katakana: s.katakana.basic },
      level: s.kanji.level,
    };
  },
  toSettings(d, seconds) {
    const part = (script: Script) => ({ on: d.parts[script].on, count: d.parts[script].all ? null : number(d.parts[script].count) });
    return {
      seconds,
      hiragana: { ...part('hiragana'), basic: d.basic.hiragana },
      katakana: { ...part('katakana'), basic: d.basic.katakana },
      kanji: { ...part('kanji'), level: d.level },
    };
  },
  Fields,
  nothing: (s) => (scripts.some((script) => s[script].on) ? null : 'Tick at least one script.'),
};
