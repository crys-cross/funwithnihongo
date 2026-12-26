import { type Script, scripts } from '../../../shared/deck.ts';
import { type WordSettings, wordsIn } from '../../../shared/games/words.ts';
import { categories, type Category } from '../../../shared/words/words.ts';
import type { Kit } from '../../round/kit.ts';

export const names: Record<Category, string> = {
  food: 'Food and drink', actions: 'Actions', animals: 'Animals', home: 'Around the house',
  body: 'Body and clothes', nature: 'Nature and weather', town: 'Town and travel', describing: 'Describing words',
};
const samples: Record<Script, { name: string; sample: string }> = {
  hiragana: { name: 'Hiragana', sample: 'たべる' },
  katakana: { name: 'Katakana', sample: 'バナナ' },
  kanji: { name: 'Kanji', sample: '食べる' },
};

type Part = { on: boolean; all: boolean; count: string };
type Draft = { scripts: Record<Script, boolean>; parts: Record<Category, Part> };
const every = <T,>(value: (category: Category) => T) => Object.fromEntries(categories.map((c) => [c, value(c)])) as Record<Category, T>;

function Fields({ draft, settings, change }: { draft: Draft; settings: WordSettings; change: (update: (draft: Draft) => Draft) => void }) {
  const setPart = (category: Category, part: Partial<Part>) => change((d) => ({ ...d, parts: { ...d.parts, [category]: { ...d.parts[category], ...part } } }));
  const all = categories.every((category) => draft.parts[category].on);
  return (
    <>
      <fieldset className="slip-row">
        <legend>Show words in</legend>
        <div className="writings">
          {scripts.map((script) => (
            <label key={script} className="tick">
              <input type="checkbox" checked={draft.scripts[script]} onChange={(e) => { const on = e.target.checked; change((d) => ({ ...d, scripts: { ...d.scripts, [script]: on } })); }} />
              <span>{samples[script].name} <span className="sample" lang="ja">{samples[script].sample}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="slip-row categories">
        <legend>Categories</legend>
        <button type="button" className="ink-button" onClick={() => change((d) => ({ ...d, parts: every((c) => ({ ...d.parts[c], on: !all })) }))}>{all ? 'Untick all' : 'Tick all'}</button>
        {categories.map((category) => {
          const part = draft.parts[category];
          const most = wordsIn(settings, category).length;
          const { count } = settings.categories[category];
          const wrong = part.on && most > 0 && count !== null && !(count >= 1 && count <= most);
          return (
            <div key={category} className="category">
              <label className="tick">
                <input type="checkbox" checked={part.on} onChange={(e) => setPart(category, { on: e.target.checked })} />
                <strong>{names[category]}</strong>
              </label>
              {part.on && most === 0 && <p>None of these are written that way.</p>}
              {part.on && most > 0 && (
                <div className="chips" role="group" aria-label={`How many words from ${names[category].toLowerCase()}`}>
                  <label className="chip"><input type="radio" name={`${category}-count`} checked={part.all} onChange={() => setPart(category, { all: true })} /><span>All {most}</span></label>
                  <label className="chip"><input type="radio" name={`${category}-count`} checked={!part.all} onChange={() => setPart(category, { all: false })} /><span>Pick a number</span></label>
                  {!part.all && (
                    <label className="amount">
                      <input inputMode="numeric" value={part.count} aria-invalid={wrong} aria-label={`Number of words from ${names[category].toLowerCase()}`} onChange={(e) => setPart(category, { count: e.target.value })} /> words
                    </label>
                  )}
                </div>
              )}
              {wrong && <p className="slip-error" role="alert">Type a number from 1 to {most}.</p>}
            </div>
          );
        })}
      </fieldset>
    </>
  );
}

export const wordOptions: Kit<WordSettings, Draft>['options'] = {
  toDraft: (s) => ({
    scripts: s.scripts,
    parts: every((c) => ({ on: s.categories[c].on, all: s.categories[c].count === null, count: String(s.categories[c].count ?? 10) })),
  }),
  toSettings: (d, seconds) => ({
    seconds,
    scripts: d.scripts,
    categories: every((c) => ({ on: d.parts[c].on, count: d.parts[c].all ? null : /^\d+$/.test(d.parts[c].count.trim()) ? Number(d.parts[c].count) : NaN })),
  }),
  Fields,
  nothing(s) {
    if (!scripts.some((script) => s.scripts[script])) return 'Tick at least one way to show words.';
    if (!categories.some((c) => s.categories[c].on)) return 'Tick at least one category.';
    return categories.some((c) => s.categories[c].on && wordsIn(s, c).length) ? null : 'No words match. Tick another category or way of writing.';
  },
};
