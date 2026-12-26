import { Led } from './Led.tsx';

type Props = { onPick: (mode: 'solo' | 'coop') => void; onExit: () => void };

const modes = [
  { id: 'solo', cloth: '一人', reading: 'ひとり', name: 'Solo', blurb: 'Just you and the deck.' },
  { id: 'coop', cloth: '二人', reading: 'ふたり', name: 'Coop', blurb: 'Two players, two phones. Most cards wins.' },
] as const;

export function Modes({ onPick, onExit }: Props) {
  return (
    <main className="modes">
      <h1>Who’s playing?</h1>
      <div className="curtains">
        {modes.map((mode) => (
          <button key={mode.id} className="curtain" onClick={() => onPick(mode.id)}>
            <span className="curtain-kana" lang="ja" aria-hidden="true">{mode.reading}</span>
            <span className="curtain-text">{[...mode.cloth].map((c) => <Led key={c} char={c} />)}</span>
            <strong>{mode.name}</strong>
            <span className="curtain-blurb">{mode.blurb}</span>
          </button>
        ))}
      </div>
      <button className="plain-button" onClick={onExit}>Back to the street</button>
    </main>
  );
}
