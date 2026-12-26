import { useEffect, useRef, useState } from 'react';
import { COUNTDOWN_MS } from '../../../shared/round.ts';
import { cue } from '../../scene/cues.ts';
import { play } from '../../sound.ts';

export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The last ten seconds of a round. */
export const isClosing = (now: number, endAt: number | null) => endAt !== null && now < endAt && endAt - now <= 10_000;

/** Time left, or time spent when there's no limit. */
export function Clock({ now, startAt, endAt }: { now: number; startAt: number; endAt: number | null }) {
  const left = endAt === null ? null : endAt - Math.max(now, startAt);
  const closing = isClosing(Math.max(now, startAt), endAt);
  const second = closing ? Math.ceil(left! / 1000) : 0;
  useEffect(() => { if (second) play('tick'); }, [second]);
  useEffect(() => {
    if (!closing) return;
    cue({ kind: 'closing', on: true });
    return () => cue({ kind: 'closing', on: false });
  }, [closing]);
  const time = clock(left ?? Math.max(0, now - startAt - 999));
  return (
    <p className={`clock${closing ? ' is-closing' : ''}${time.length > 4 ? ' is-long' : ''}`} role="timer">
      <span key={second}>{time}</span>
      {left === null && <small>no limit</small>}
    </p>
  );
}

/** 三, 二, 一 before the first card. */
export function Countdown({ now, startAt }: { now: number; startAt: number }) {
  const left = Math.max(0, Math.ceil(Math.min(startAt - now, COUNTDOWN_MS) / 1000));
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (left > 0) play('count');
    else if (previous.current) play('go');
    previous.current = left;
  }, [left]);
  if (left <= 0) return null;
  return <p className="countdown" role="status"><b key={left} lang="ja">{['一', '二', '三'][left - 1]}</b><span className="visually-hidden">{left}</span></p>;
}
