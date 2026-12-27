import { useEffect, useLayoutEffect, useState } from 'react';
import type { BaseSettings } from '../../shared/games/types.ts';
import { type Action, advance, COUNTDOWN_MS, start } from '../../shared/round.ts';
import { cue } from '../scene/cues.ts';
import { play } from '../sound.ts';
import { Icon } from '../ui/Icon.tsx';
import { useAnswerHint } from './answerHint.ts';
import { Board } from './Board.tsx';
import { Clock, Countdown, isClosing, useNow } from './Clock.tsx';
import { CountUp } from './CountUp.tsx';
import { fortuneFor } from './fortune.ts';
import { useKit } from './kit.ts';
import { finale } from './layout.ts';
import { LastCard, Results } from './Results.tsx';
import { Preparing } from './Waiting.tsx';
import { ShowAnswer } from './ShowAnswer.tsx';
import { SettingsDialog } from './SettingsDialog.tsx';
import { usePrepared } from './usePrepared.ts';
import { useRoundMusic } from './useRoundMusic.ts';

type Props = { settings: BaseSettings; onStart: (settings: BaseSettings) => void; onExit: () => void };

export function Solo({ settings, onStart, onExit }: Props) {
  const { id, rules, Input, outOfOrder } = useKit();
  const { state, retry } = usePrepared(settings);
  const loaded = state === 'ready';
  const [deck] = useState(() => rules.buildDeck(settings));
  const [startAt, setStartAt] = useState(() => (loaded ? Date.now() + COUNTDOWN_MS : Infinity));
  // Before the first paint, so the clock never shows without a time.
  useLayoutEffect(() => { if (loaded) setStartAt(Date.now() + COUNTDOWN_MS); }, [loaded]);
  const [progress, setProgress] = useState(start);
  const [helped, setHelped] = useState<string[]>([]);
  const [misordered, setMisordered] = useState<string[]>([]);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);

  const now = useNow(endedAt === null && pausedAt === null);
  const endAt = settings.seconds === null ? null : startAt + settings.seconds * 1000;
  const started = now >= startAt;
  const done = progress.index === deck.length;
  const over = done || (endAt !== null && now >= endAt);

  useEffect(() => {
    if (!over || endedAt !== null) return;
    setEndedAt(endAt === null ? Date.now() : Math.min(Date.now(), endAt));
    play('finish');
  }, [over, endedAt, endAt]);
  useEffect(() => { if (endedAt !== null) finale('persimmon'); }, [endedAt]);

  useRoundMusic(over || endedAt !== null ? 'over' : started && pausedAt === null ? 'playing' : 'ready', streak, isClosing(now, endAt));

  // A new round, or leaving, empties the sky.
  useEffect(() => () => cue({ kind: 'clear' }), []);

  const act = (action: Action) => {
    // The clock on screen can be a tenth of a second behind.
    if (endAt !== null && Date.now() >= endAt) return;
    const next = advance(progress, deck, action, rules);
    if (next === progress) return;
    setProgress(next);
    if (action.kind === 'help') {
      setStreak(0);
      setHelped((list) => [...list, deck[progress.index]!]);
      play('help');
    } else {
      if (outOfOrder?.(deck[progress.index]!, action.text)) setMisordered((list) => [...list, deck[progress.index]!]);
      play('correct', streak);
      setStreak(streak + 1);
    }
  };

  const ready = started && pausedAt === null && endedAt === null;
  const canHelp = ready && !progress.helped && !done;
  const { hinting, touch } = useAnswerHint(progress.index, canHelp);

  // Looking at the settings stops the clock. Closing them without a change picks up where it left off.
  const resume = () => {
    if (pausedAt === null) return;
    setStartAt((at) => at + Date.now() - pausedAt);
    setPausedAt(null);
  };

  const dialog = pausedAt !== null && <SettingsDialog initial={settings} action="Restart round" onSubmit={onStart} onClose={resume} />;

  if (endedAt !== null) {
    const seconds = Math.max(1, Math.round((endedAt - startAt) / 1000));
    return (
      <main className="round">
        <Results
          title={done ? 'Deck cleared!' : 'Time’s up!'}
          helped={helped}
          outOfOrder={misordered}
          luck={fortuneFor(progress, deck.length)}
          actions={<>
            <button className="lantern-button" onClick={() => onStart(settings)}>Play again</button>
            <button className="plain-button" onClick={() => setPausedAt(Date.now())}>Change settings</button>
            <button className="plain-button" onClick={onExit}>Leave</button>
          </>}
        >
          <p className="final tint-persimmon"><strong><CountUp to={progress.score} /></strong> {progress.score === 1 ? 'card' : 'cards'} in {seconds} {seconds === 1 ? 'second' : 'seconds'}</p>
        </Results>
        {pausedAt !== null && <SettingsDialog initial={settings} action="Start round" onSubmit={onStart} onClose={() => setPausedAt(null)} />}
      </main>
    );
  }

  if (!loaded) return <main className="round"><Preparing failed={state === 'failed'} onRetry={retry} onLeave={onExit} /></main>;

  return (
    <main className="round" data-game={id}>
      <header className="round-bar">
        <button className="plain-button square" onClick={onExit} aria-label="Leave the round"><Icon name="close" /></button>
        <button className="plain-button square" onClick={() => setPausedAt(Date.now())} aria-label="Change settings"><Icon name="settings" /></button>
        <Clock now={pausedAt ?? now} startAt={startAt} endAt={endAt} />
      </header>
      <div className="boards">
        <Board deck={deck} progress={progress} tint="persimmon" running={started} />
        {pausedAt === null && <Countdown now={now} startAt={startAt} />}
      </div>
      <LastCard card={deck[progress.index - 1]} deck={deck}>
        <ShowAnswer disabled={!canHelp} hinting={hinting} onHelp={() => act({ kind: 'help', index: progress.index })} />
      </LastCard>
      <Input
        card={deck[progress.index]} ready={ready} helped={progress.helped}
        onCorrect={(text) => act({ kind: 'answer', index: progress.index, text })}
        onActivity={touch}
      />
      {dialog}
    </main>
  );
}
