import { useEffect, useState } from 'react';
import { buildDeck, type Settings } from '../../../shared/deck.ts';
import { type Action, advance, COUNTDOWN_MS, start } from '../../../shared/round.ts';
import { cue } from '../../scene/cues.ts';
import { play } from '../../sound.ts';
import { Icon } from '../../ui/Icon.tsx';
import { AnswerBox } from './AnswerBox.tsx';
import { Board } from './Board.tsx';
import { Clock, Countdown, isClosing, useNow } from './Clock.tsx';
import { CountUp } from './CountUp.tsx';
import { fortuneFor } from './fortune.ts';
import { finale } from './layout.ts';
import { LastCard, Results } from './Results.tsx';
import { SettingsDialog } from './SettingsDialog.tsx';
import { useRoundMusic } from './useRoundMusic.ts';

type Props = { settings: Settings; onStart: (settings: Settings) => void; onExit: () => void };

export function Solo({ settings, onStart, onExit }: Props) {
  const [deck] = useState(() => buildDeck(settings));
  const [startAt, setStartAt] = useState(() => Date.now() + COUNTDOWN_MS);
  const [progress, setProgress] = useState(start);
  const [helped, setHelped] = useState<string[]>([]);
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
    const next = advance(progress, deck, action);
    if (next === progress) return;
    setProgress(next);
    if (action.kind === 'help') {
      setStreak(0);
      setHelped((list) => [...list, deck[progress.index]!]);
      play('help');
    } else {
      play('correct', streak);
      setStreak(streak + 1);
    }
  };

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

  return (
    <main className="round">
      <header className="round-bar">
        <button className="plain-button square" onClick={onExit} aria-label="Leave the round"><Icon name="close" /></button>
        <button className="plain-button square" onClick={() => setPausedAt(Date.now())} aria-label="Change settings"><Icon name="settings" /></button>
        <Clock now={pausedAt ?? now} startAt={startAt} endAt={endAt} />
      </header>
      <div className="boards">
        <Board deck={deck} progress={progress} tint="persimmon" running={started} />
        {pausedAt === null && <Countdown now={now} startAt={startAt} />}
      </div>
      <LastCard char={deck[progress.index - 1]} deck={deck} />
      <AnswerBox
        char={deck[progress.index]} ready={started && pausedAt === null} helped={progress.helped}
        onCorrect={(text) => act({ kind: 'answer', index: progress.index, text })}
        onHelp={() => act({ kind: 'help', index: progress.index })}
      />
      {dialog}
    </main>
  );
}
