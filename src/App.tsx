import { lazy, type PointerEvent, Suspense, useEffect, useRef, useState } from 'react';
import { games } from './games/registry.ts';
import { Market } from './Market.tsx';
import { play, setMood, startSound, toggleMuted, useMuted } from './sound.ts';
import { Comforts } from './ui/Comforts.tsx';
import { Credits } from './ui/Credits.tsx';
import { Icon } from './ui/Icon.tsx';
import { useFullscreen } from './ui/useFullscreen.ts';

const Game = lazy(() => import('./round/Game.tsx'));

const SWIPE = 45;

/** Stalls between here and the nearest open one. Positive means it's to the left. */
function awayFromMusic(stall: number) {
  const distances = games.flatMap((game, i) => (game.open ? [stall - i] : []));
  return distances.reduce((best, away) => (Math.abs(away) < Math.abs(best) ? away : best), distances[0] ?? 0);
}

/** A join link names its game. -1 if it doesn't, or names one that isn't open. */
function gameFromLink() {
  const id = new URLSearchParams(location.search).get('game');
  return games.findIndex((game) => game.open && game.id === id);
}
const brokenLink = new URLSearchParams(location.search).has('join') && gameFromLink() === -1;

function takeJoinCode() {
  const code = new URLSearchParams(location.search).get('join');
  return code && /^[A-Z0-9]{8}$/i.test(code) && gameFromLink() !== -1 ? code.toUpperCase() : null;
}

export function App() {
  const [entered, setEntered] = useState(false);
  const [stall, setStall] = useState(() => Math.max(0, gameFromLink()));
  const [playing, setPlaying] = useState(false);
  const [credits, setCredits] = useState(false);
  const [joinCode, setJoinCode] = useState(takeJoinCode);
  const entry = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const fullscreen = useFullscreen();
  const muted = useMuted();
  const game = games[stall]!;

  useEffect(() => {
    if (!entry.current?.open) entry.current?.showModal();
    const tap = (event: MouseEvent) => {
      if ((event.target as Element).closest?.('button, a, label')) play('tap');
    };
    document.addEventListener('click', tap);
    return () => document.removeEventListener('click', tap);
  }, []);

  const walk = (by: number) => {
    const next = Math.min(games.length - 1, Math.max(0, stall + by));
    if (next !== stall) { setStall(next); play('step'); }
  };
  const onStreet = entered && !playing && !credits;

  useEffect(() => {
    if (!onStreet) return;
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') walk(-1);
      if (event.key === 'ArrowRight') walk(1);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  // The music comes from the nearest open stall. During a game, the game leads it.
  useEffect(() => {
    if (!playing) setMood({ at: 'street', away: awayFromMusic(stall) });
  }, [playing, stall]);

  const enter = () => {
    startSound();
    setEntered(true);
    if (joinCode) setPlaying(true);
  };
  const open = () => setPlaying(true);
  const exit = () => {
    setPlaying(false);
    setJoinCode(null);
  };

  const lift = (event: PointerEvent) => {
    const from = swipe.current;
    swipe.current = null;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(event.clientY - from.y)) walk(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <Market view={!entered ? 'entry' : playing ? 'sky' : 'street'} stall={stall} />

      <dialog ref={entry} className="entry" aria-labelledby="site-title" onClose={enter}>
        <div className="title">
          <h1 id="site-title"><span>Fun with</span> <span>Nihongo</span></h1>
          <p>{joinCode ? 'A friend is waiting to race you.' : brokenLink ? 'That invite link isn’t complete. Ask your friend to send it again.' : 'A night market of small Japanese games.'}</p>
        </div>
        <div className="actions">
          {fullscreen.supported && (
            <button className="lantern-button" onClick={() => { void fullscreen.enter(); entry.current?.close(); }}>
              {joinCode ? 'Join fullscreen' : 'Enter fullscreen'}
            </button>
          )}
          <button className={fullscreen.supported ? 'plain-button' : 'lantern-button'} onClick={() => entry.current?.close()}>
            {joinCode ? 'Join' : 'Enter'}
          </button>
          <div className="small-print"><Comforts /></div>
        </div>
      </dialog>

      {entered && !playing && (
        <main
          className="street"
          onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={lift}
          onPointerCancel={() => { swipe.current = null; }}
        >
          <div className="stall-panel">
            <button className="plain-button square" onClick={() => walk(-1)} disabled={stall === 0} aria-label="Previous stall"><Icon name="left" /></button>
            <div className="stall-name" key={game.id} aria-live="polite">
              <h1>{game.open ? game.name : 'Not open yet'}</h1>
              <p>{game.open ? game.blurb : 'A new game is being set up here.'}</p>
            </div>
            <button className="plain-button square" onClick={() => walk(1)} disabled={stall === games.length - 1} aria-label="Next stall"><Icon name="right" /></button>
            <div className="stall-action">
              {game.open
                ? <button className="lantern-button" onClick={open}>Play {game.name.toLowerCase()}</button>
                : <button className="plain-button" onClick={() => { setStall(stall - awayFromMusic(stall)); play('step'); }}>Back to the open stalls</button>}
              <div className="small-print">
                <button className="text-button" onClick={() => setCredits(true)}>Credits</button>
                <Comforts />
              </div>
            </div>
          </div>
        </main>
      )}

      {playing && game.open && (
        <Suspense fallback={<p className="loading" role="status">Setting up the stall…</p>}>
          <Game id={game.id} joinCode={joinCode} onStall={(id) => setStall(games.findIndex((g) => g.id === id))} onExit={exit} />
        </Suspense>
      )}

      {credits && <Credits onClose={() => setCredits(false)} />}

      {entered && (
        <div className="corner">
          <button className="plain-button square" onClick={toggleMuted} aria-pressed={muted} aria-label="Mute sound"><Icon name={muted ? 'muted' : 'sound'} /></button>
          {fullscreen.supported && (
            <button className="plain-button square" onClick={() => void fullscreen.toggle()} aria-label={fullscreen.active ? 'Leave fullscreen' : 'Go fullscreen'}>
              <Icon name={fullscreen.active ? 'window' : 'fullscreen'} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
