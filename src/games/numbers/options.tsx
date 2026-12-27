import { kanjiGroups, limits, MOST_CARDS, type NumberSettings } from '../../../shared/games/numbers.ts';
import type { Kit } from '../../round/kit.ts';

/** 1000000 as 1,000,000. */
export const plain = (value: number) => value.toLocaleString('en-US');

const COUNTS = [10, 20, 50];
type Draft = { kanji: boolean; limit: number; own: boolean; preset: number; count: string };

function Fields({ draft, settings, change }: { draft: Draft; settings: NumberSettings; change: (update: (draft: Draft) => Draft) => void }) {
  const set = (part: Partial<Draft>) => change((d) => ({ ...d, ...part }));
  const wrong = !(settings.count >= 1 && settings.count <= MOST_CARDS);
  return (
    <>
      <fieldset className="slip-row">
        <legend>Mode</legend>
        <div className="chips">
          <label className="chip"><input type="radio" name="mode" checked={!draft.kanji} onChange={() => set({ kanji: false })} /><span>Normal</span></label>
          <label className="chip"><input type="radio" name="mode" checked={draft.kanji} onChange={() => set({ kanji: true })} /><span>Kanji</span></label>
        </div>
        <p className="mode-sample">{draft.kanji ? <>See <b lang="ja">四十二</b>, type <b>42</b>.</> : <>See <b>42</b>, type <b lang="ja">よんじゅうに</b> or yonjuuni.</>}</p>
      </fieldset>
      <fieldset className="slip-row">
        <legend className="visually-hidden">Highest number</legend>
        <label className="amount limit">
          <strong>Highest number</strong>
          <select value={draft.limit} onChange={(e) => set({ limit: Number(e.target.value) })}>
            {limits.map((limit) => <option key={limit} value={limit}>{plain(limit)} ({kanjiGroups(limit).join('')})</option>)}
          </select>
        </label>
      </fieldset>
      <fieldset className="slip-row">
        <legend>Cards</legend>
        <div className="chips">
          {COUNTS.map((count) => (
            <label key={count} className="chip"><input type="radio" name="count" checked={!draft.own && draft.preset === count} onChange={() => set({ own: false, preset: count })} /><span>{count}</span></label>
          ))}
          <label className="chip"><input type="radio" name="count" checked={draft.own} onChange={() => set({ own: true })} /><span>Pick a number</span></label>
          {draft.own && <label className="amount"><input inputMode="numeric" value={draft.count} aria-invalid={wrong} aria-label="Number of cards" onChange={(e) => set({ count: e.target.value })} /> cards</label>}
        </div>
        {wrong && <p className="slip-error" role="alert">Type a number from 1 to {MOST_CARDS}.</p>}
        {!wrong && settings.count > settings.limit && <p>There are only {settings.limit} numbers up to {settings.limit}.</p>}
      </fieldset>
    </>
  );
}

export const numberOptions: Kit<NumberSettings, Draft>['options'] = {
  toDraft({ kanji, limit, count }) {
    const own = !COUNTS.includes(count);
    return { kanji, limit, own, preset: own ? 20 : count, count: String(count) };
  },
  toSettings: ({ kanji, limit, own, preset, count }, seconds) => ({ seconds, kanji, limit, count: !own ? preset : /^\d+$/.test(count.trim()) ? Number(count) : NaN }),
  Fields,
  nothing: () => null,
};
