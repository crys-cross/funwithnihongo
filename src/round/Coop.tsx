import QRCode from 'qrcode';
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { BaseSettings, GameId } from '../../shared/games/types.ts';
import { type RoomState, winner } from '../../shared/protocol.ts';
import { cue } from '../scene/cues.ts';
import { play } from '../sound.ts';
import { Icon } from '../ui/Icon.tsx';
import { useAnswerHint } from './answerHint.ts';
import { Board } from './Board.tsx';
import { Clock, Countdown, isClosing, useNow } from './Clock.tsx';
import { CountUp } from './CountUp.tsx';
import { fortuneFor } from './fortune.ts';
import { GuestLeave } from './GuestLeave.tsx';
import { KitContext } from './kit.ts';
import { finale } from './layout.ts';
import { canSleep } from './raceServer.ts';
import { RematchDialog } from './RematchDialog.tsx';
import { LastCard, Results } from './Results.tsx';
import { RoomClient, type RoomView } from './roomClient.ts';
import { saveSettings } from './settings.ts';
import { SettingsDialog } from './SettingsDialog.tsx';
import { ShowAnswer } from './ShowAnswer.tsx';
import { useGameKit } from './useGameKit.ts';
import { useRoundMusic } from './useRoundMusic.ts';
import { Preparing, Waiting } from './Waiting.tsx';

export type CoopGoal = { t: 'create'; settings: BaseSettings } | { t: 'join'; code: string };
type Props = {
  goal: CoopGoal;
  /** The stall this started at. After that, the room says which game it is. */
  game: GameId;
  onStall: (id: GameId) => void;
  onNewRoom: () => void; onExit: () => void;
};

const tints = ['persimmon', 'current'] as const;
/** Player 1 is on the right and player 2 on the left, for sound and fireworks too. */
const sides = [1, -1] as const;

const endings: Record<NonNullable<RoomView['ended']>, { title: string; text: string }> = {
  gone: { title: 'That room has closed', text: 'Links stop working after a while. Start a new room and share the new link.' },
  full: { title: 'That race is full', text: 'Two players are already in. Start your own room instead.' },
  busy: { title: 'Every table is taken', text: 'Too many races are running right now. Try again in a few minutes.' },
  idle: { title: 'The room closed', text: 'Nobody played for a while. Start a new room when you’re ready.' },
  left: { title: 'The other player left', text: 'The room closed when they went. Start a new one to play again.' },
  moved: { title: 'You’re playing in another tab', text: 'This seat was opened somewhere else. Carry on there.' },
  invalid: { title: 'Those settings didn’t work', text: 'Start a new room and choose them again.' },
  unreachable: { title: 'Can’t reach the game', text: 'The race server isn’t answering. Check your internet connection, or try again in a few minutes.' },
};

/** A server that's awake answers well within this. */
const SLOW_MS = 4000;

const onLocalhost = ['localhost', '127.0.0.1'].includes(location.hostname);

/**
 * The address to invite player 2 to. A phone can't open localhost, so when the game runs on
 * this computer, scripts/serve.ts gives its Wi-Fi address instead. null if it has none.
 */
async function inviteOrigin(): Promise<string | null> {
  if (!onLocalhost) return location.origin;
  try {
    const { origin } = (await (await fetch('/wifi-address')).json()) as { origin: unknown };
    return typeof origin === 'string' ? origin : null;
  } catch {
    return null;
  }
}

function Lobby({ room, onSettings, onLeave }: { room: RoomState; /** Missing until the game has loaded. */ onSettings: (() => void) | undefined; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  // undefined while it's being looked up.
  const [origin, setOrigin] = useState<string | null | undefined>(onLocalhost ? undefined : location.origin);
  const link = origin === undefined ? '' : `${origin ?? location.origin}/?join=${room.code}&game=${room.game}`;

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  useEffect(() => { void inviteOrigin().then(setOrigin); }, []);
  useEffect(() => { if (link) void QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setQr); }, [link]);

  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: 'Race me at Fun with Nihongo', url: link }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      field.current?.select(); // No clipboard here: leave the link selected to copy by hand.
    }
  };

  return (
    <dialog ref={dialog} className="slip lobby" aria-labelledby="lobby-title" onCancel={(e) => { e.preventDefault(); onLeave(); }}>
      <h2 id="lobby-title">Invite player 2</h2>
      <p>Scan this with their phone, or send them the link. The race starts when they join.</p>
      <div className="qr" role="img" aria-label="QR code for the link below" dangerouslySetInnerHTML={{ __html: qr }} />
      <label className="link-row">
        <span className="visually-hidden">Link for player 2</span>
        <input ref={field} readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
      </label>
      {origin === null && <p className="slip-error" role="alert">This link only works on this computer. Connect it to Wi-Fi to play with a phone.</p>}
      {onLocalhost && origin && <p>Player 2 needs to be on the same Wi-Fi as this computer.</p>}
      <div className="slip-actions">
        <p role="status">{copied ? 'Link copied.' : 'Waiting for player 2…'}</p>
        <button className="ink-button" onClick={onLeave}>Cancel</button>
        <button className="ink-button" disabled={!onSettings} onClick={onSettings}>Settings</button>
        <button className="lantern-button" onClick={() => void share()}>{typeof navigator.share === 'function' ? 'Send link' : 'Copy link'}</button>
      </div>
    </dialog>
  );
}

/** Before the room arrives. A long wait on the live site means its server was asleep. */
function Connecting({ text, children }: { text: string; children: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!canSleep()) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return <Waiting text={slow ? 'Waking up the race server. This can take about a minute.' : text}>{children}</Waiting>;
}

/** One room, from joining it to leaving. Its connection stays open when the race moves to another game. */
export function Coop({ goal, game: first, onStall, onNewRoom, onExit }: Props) {
  const [client] = useState(() => new RoomClient(goal, first));
  const view = useSyncExternalStore(client.subscribe, client.snapshot);
  const { room, seat, mine, offset, ended, status, sync } = view;
  const game = room?.game ?? first;
  const { kit, failed, retry } = useGameKit(game, true);
  const [picking, setPicking] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [helped, setHelped] = useState<string[]>([]);
  const [misordered, setMisordered] = useState<string[]>([]);
  const [streak, setStreak] = useState(0);

  useEffect(() => { client.open(); return client.close; }, [client]);
  // The round waits until both players' devices have the game.
  useEffect(() => { if (kit) client.useGame(kit); }, [client, kit]);
  // Both players walk to the stall player 1 picked.
  useEffect(() => { if (game !== first) onStall(game); }, [game, first, onStall]);
  useEffect(() => { setPicking(false); setSettingUp(false); }, [game]);

  // Keep the link in the address bar, so reloading the page comes back to this seat.
  const code = room?.code;
  useEffect(() => {
    if (!code || ended) return;
    history.replaceState(null, '', `/?join=${code}&game=${game}`);
    return () => history.replaceState(null, '', '/');
  }, [code, ended, game]);

  const playing = room?.phase === 'playing';
  const now = useNow(playing ?? false) + offset;
  const round = room?.round ?? 0;
  useEffect(() => {
    if (round === 0) return;
    setHelped([]);
    setMisordered([]);
    setPicking(false);
    setSettingUp(false);
    setStreak(0);
    if (round === 1) play('join');
  }, [round]);

  const result = room?.phase === 'results' && seat !== null ? winner(room) : undefined;
  useEffect(() => {
    if (result === undefined) return;
    play('finish');
    finale(result === null ? 'lamp' : tints[result]);
  }, [result, round]);

  const started = playing && now >= room.startAt;
  const over = playing && ((room.endAt !== null && now >= room.endAt) || room.seats.some((s) => s?.progress.index === room.deck.length));
  const stage = ended || over || room?.phase === 'results' ? 'over' : !playing ? 'waiting' : started ? 'playing' : 'ready';
  useRoundMusic(stage, streak, playing && isClosing(now, room.endAt));

  // The sky belongs to a round and its results. A new round, a wait or a closed room empties it.
  const scene = ended ? 'ended' : room?.phase === 'lobby' ? 'lobby' : round;
  useEffect(() => () => cue({ kind: 'clear' }), [scene]);

  // The other player's right answers sound from their own side.
  const rival = seat === 0 ? 1 : 0;
  const rivalIndex = room?.seats[rival]?.progress.index ?? 0;
  // Answers given while this player was away are old news.
  const seen = useRef({ sync, index: rivalIndex });
  useEffect(() => {
    const before = seen.current;
    seen.current = { sync, index: rivalIndex };
    if (playing && before.sync === sync && rivalIndex > before.index) play('rival', 0, sides[rival] * 0.7);
  }, [rivalIndex, rival, playing, sync]);

  const ready = Boolean(kit) && started === true && !over && !settingUp;
  // This player may have cleared the deck before the server knows.
  const canHelp = ready && mine !== null && !mine.helped && mine.index < room!.deck.length;
  const { hinting, touch } = useAnswerHint(mine?.index ?? 0, canHelp);

  const exit = () => { client.leave(); onExit(); };

  if (ended) {
    const { title, text } = endings[ended];
    return (
      <main className="round">
        <Results title={title} helped={[]} actions={<>
          {ended !== 'moved' && <button className="lantern-button" onClick={onNewRoom}>Start a new room</button>}
          <button className="plain-button" onClick={onExit}>Leave</button>
        </>}><p className="final-note">{text}</p></Results>
      </main>
    );
  }

  if (!room || seat === null || !mine) {
    return (
      <main className="round">
        <Connecting text={goal.t === 'create' ? 'Setting up your room…' : 'Joining the race…'}>
          {/* The seat can be ours before the room arrives, and then the other player needs to hear about it. */}
          <button className="plain-button" onClick={seat === null ? onExit : exit}>Cancel</button>
        </Connecting>
      </main>
    );
  }

  if (failed) return <main className="round"><Preparing failed onRetry={retry} onLeave={exit} /></main>;

  const settingsDialog = settingUp && kit && (
    <SettingsDialog
      initial={room.settings}
      action={room.seats[1] ? 'Start new round' : 'Save'}
      onSubmit={(settings) => { saveSettings(kit, settings); client.restart(kit.id, settings); setSettingUp(false); }}
      onClose={() => setSettingUp(false)}
    />
  );

  if (room.phase === 'lobby' || !kit) {
    const other = seat === 0 ? 'player 2' : 'player 1';
    return (
      <main className="round">
        {room.seats[1]
          ? <Waiting text={!kit ? 'Setting up the stall…' : room.seats[rival]!.here ? `Waiting for ${other} to set up…` : `Waiting for ${other} to come back…`}><button className="plain-button" onClick={exit}>Leave</button></Waiting>
          : <Lobby room={room} onSettings={kit ? () => setSettingUp(true) : undefined} onLeave={exit} />}
        {/* Once player 2 is in, the round is on its way with the settings it has. */}
        {kit && !room.seats[1] && <KitContext value={kit}>{settingsDialog}</KitContext>}
      </main>
    );
  }

  const { Input } = kit;
  const scores = room.seats.map((s, i) => (i === seat && playing ? mine.score : s?.progress.score ?? 0)) as [number, number];
  const names = seat === 0 ? ['You', 'Player 2'] : ['Player 1', 'You'];

  if (room.phase === 'results') {
    const title = result === null ? 'It’s a draw!' : result === seat ? 'You win!' : `${names[rival]} wins!`;
    return (
      <KitContext value={kit}><main className="round">
        <Results title={title} helped={helped} outOfOrder={misordered} luck={fortuneFor(room.seats[seat]!.progress, room.deck.length)} actions={<>
          {seat === 0 ? <>
            <button className="lantern-button" onClick={() => setPicking(true)}>Race again</button>
            <button className="plain-button" onClick={() => setSettingUp(true)}>Change settings</button>
            <button className="plain-button" onClick={exit}>Leave</button>
          </> : <GuestLeave onLeave={exit} />}
        </>}>
          <div className="versus">
            {([1, 0] as const).map((n) => (
              <p key={n} className={`tint-${tints[n]}${result === n ? ' is-winner' : ''}`}><span>{names[n]}</span><strong><CountUp to={scores[n]} /></strong></p>
            ))}
          </div>
          {!room.seats[rival]?.here && <p className="final-note">{names[rival]} lost connection. They can come back with the same link.</p>}
        </Results>
        {settingsDialog}
        {picking && <RematchDialog current={kit.id} settings={room.settings} online={status === 'open'} onRace={client.restart} onClose={() => setPicking(false)} />}
      </main></KitContext>
    );
  }

  const other = room.seats[rival]!;
  const note = !other.here ? 'reconnecting…' : other.progress.helped ? 'looked it up' : null;

  return (
    <KitContext value={kit}><main className="round" data-game={kit.id}>
      <header className="round-bar">
        <button className="plain-button square" onClick={exit} aria-label="Leave the race"><Icon name="close" /></button>
        {seat === 0 && <button className="plain-button square" onClick={() => setSettingUp(true)} aria-label="Change settings"><Icon name="settings" /></button>}
        <Clock now={now} startAt={room.startAt} endAt={room.endAt} />
      </header>
      <div className="boards is-race">
        {([0, 1] as const).map((n) => (n === seat
          ? <Board key={`${round}-${n}`} deck={room.deck} progress={mine} tint={tints[n]} side={sides[n]} sync={sync} label="You" running={started} note={status === 'open' ? null : 'reconnecting…'} />
          : <Board key={`${round}-${n}`} deck={room.deck} progress={other.progress} tint={tints[n]} side={sides[n]} sync={sync} label={names[n]} rival running={started} note={note} />))}
        <Countdown key={round} now={now} startAt={room.startAt} />
      </div>
      <LastCard card={room.deck[mine.index - 1]} deck={room.deck} hint={mine.helped ? room.deck[mine.index] : undefined}>
        <ShowAnswer
          disabled={!canHelp} hinting={hinting}
          onHelp={() => {
            client.act({ kind: 'help', index: mine.index });
            setHelped((list) => [...list, room.deck[mine.index]!]);
            setStreak(0);
            play('help');
          }}
        />
      </LastCard>
      <Input
        key={round} card={room.deck[mine.index]} ready={ready} helped={mine.helped}
        onCorrect={(text) => {
          client.act({ kind: 'answer', index: mine.index, text });
          if (kit.outOfOrder?.(room.deck[mine.index]!, text)) setMisordered((list) => [...list, room.deck[mine.index]!]);
          play('correct', streak, sides[seat] * 0.3);
          setStreak(streak + 1);
        }}
        onActivity={touch}
      />
      {settingsDialog}
    </main></KitContext>
  );
}
