import { useSyncExternalStore } from 'react';
import { type Instruments, makeInstruments } from './instruments.ts';
import { type Mood, Music } from './music.ts';

/** Every sound is made in the browser, so there are no audio files to download. */

const MUTED_KEY = 'yomise-muted';
const MUSIC_KEY = 'yomise-music';
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Private mode: just don't remember. */ } };

/** In front of the open stall. */
export const STREET: Mood = { at: 'street', away: 0 };
/** How far ahead notes are planned, in seconds. Long enough to ride out a slow frame on a phone. */
const AHEAD = 0.25;

let muted = stored(MUTED_KEY) === '1';
let musicOn = stored(MUSIC_KEY) !== 'off';
let mood: Mood = STREET;
let ctx: AudioContext | null = null;
let master: GainNode;
let echo: GainNode;
let crickets: GainNode;
let kit: Instruments;
let music: Music;
const listeners = new Set<() => void>();

function build() {
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);

  echo = ctx.createGain();
  echo.gain.value = 0.28;
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.27;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 1800;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.34;
  echo.connect(delay).connect(damp).connect(master);
  damp.connect(feedback).connect(delay);

  kit = makeInstruments(ctx, [master, echo]);
  music = new Music(ctx, master);
  setInterval(() => { if (!muted && ctx?.state === 'running') music.play(ctx.currentTime + AHEAD); }, 60);

  // Night insects: a high tone, chopped quickly, that comes and goes.
  crickets = ctx.createGain();
  crickets.gain.value = 0;
  const tone = ctx.createOscillator();
  tone.frequency.value = 4300;
  const chirp = ctx.createGain();
  chirp.gain.value = 0.5;
  const trill = ctx.createOscillator();
  trill.type = 'square';
  trill.frequency.value = 24;
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  const swell = ctx.createGain();
  swell.gain.value = 0.5;
  const slow = ctx.createOscillator();
  slow.frequency.value = 0.31;
  const slowDepth = ctx.createGain();
  slowDepth.gain.value = 0.5;
  trill.connect(depth).connect(chirp.gain);
  slow.connect(slowDepth).connect(swell.gain);
  tone.connect(chirp).connect(swell).connect(crickets).connect(master);
  for (const osc of [tone, trill, slow]) osc.start();
}

const sounds = {
  /** Two wooden blocks: any button. */
  tap: () => kit.clack({ volume: 0.4 }),
  step: () => kit.clack({ volume: 0.22 }, 0.7),
  /** Each right answer climbs the scale, so a streak plays a tune. */
  correct: (streak = 0, pan = 0) => {
    const step = streak % 11;
    kit.pluck(step + 2, { pan });
    kit.pluck(step + 5, { at: 0.075, volume: 0.36, pan });
    kit.hiss(5200, 1.2, 0.35, 0.05, { pan });
  },
  /** A full lantern string lets go: a run up the scale and a shimmer. */
  full: () => { kit.taiko({ volume: 0.55, at: 0.3 }); [2, 4, 5, 7, 9, 10, 12].forEach((s, i) => kit.pluck(s, { at: 0.34 + i * 0.06, volume: 0.3, pan: i * 0.12 - 0.36 })); kit.hiss(7400, 1.4, 1.1, 0.045, { at: 0.6 }); },
  /** The other player's right answer, further away. */
  rival: (_streak = 0, pan = 0) => kit.pluck(0, { volume: 0.16, pan }),
  wrong: () => { kit.thump(210, 150, 0.16, 0.35); kit.clack({ volume: 0.25 }, 0.45); },
  /** Someone building a stall, behind its shutter. */
  knock: () => { kit.clack({ volume: 0.16 }, 0.42); kit.thump(170, 105, 0.12, 0.14); },
  help: () => { kit.pluck(4, { volume: 0.3 }); kit.pluck(1, { at: 0.12, volume: 0.3 }); },
  count: () => kit.taiko({ volume: 0.7 }),
  go: () => { kit.taiko({ volume: 1 }); kit.clack({ volume: 0.5, at: 0.02 }); kit.pluck(7, { at: 0.04 }); },
  /** The last few seconds. With music on, the faster drums say it instead. */
  tick: () => kit.clack({ volume: 0.3 }, 1.3),
  boom: (_streak = 0, pan = 0) => { kit.thump(95, 38, 0.7, 0.4, { pan }); kit.hiss(900, 0.5, 0.7, 0.14, { pan, type: 'lowpass' }); kit.hiss(6200, 0.8, 0.9, 0.05, { at: 0.12, pan }); },
  join: () => { kit.pluck(2); kit.pluck(5, { at: 0.1 }); kit.taiko({ volume: 0.5, at: 0.2 }); },
  finish: () => { kit.taiko({ volume: 1 }); kit.taiko({ volume: 0.8, at: 0.22 }); kit.taiko({ volume: 1, at: 0.4 }); [0, 2, 4, 5, 7, 9, 10].forEach((s, i) => kit.pluck(s, { at: 0.5 + i * 0.085, volume: 0.42 })); },
};
export type SoundName = keyof typeof sounds;

export function play(name: SoundName, streak = 0, pan = 0) {
  if (!ctx || muted || ctx.state !== 'running' || (name === 'tick' && musicOn)) return;
  sounds[name](streak, pan);
}

/** Browsers only allow sound after a tap, so call this from one. */
export function startSound() {
  try {
    if (!ctx) build();
    void ctx!.resume();
    setMood(mood);
  } catch {
    ctx = null; // No audio on this device. Everything else still works.
  }
}

/** Tells the music and the insects where the player is and how it's going. */
export function setMood(next: Mood) {
  mood = next;
  if (!ctx) return;
  music.set(musicOn ? mood : { at: 'rest' });
  crickets.gain.setTargetAtTime(mood.at === 'street' ? 0.006 : 0.0015, ctx.currentTime, 0.6);
}

export function toggleMusic() {
  musicOn = !musicOn;
  remember(MUSIC_KEY, musicOn ? 'on' : 'off');
  setMood(mood);
  listeners.forEach((listener) => listener());
}

export function toggleMuted() {
  muted = !muted;
  remember(MUTED_KEY, muted ? '1' : '0');
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
  listeners.forEach((listener) => listener());
}

document.addEventListener('visibilitychange', () => {
  if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume());
});

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMuted = () => useSyncExternalStore(subscribe, () => muted);
export const useMusic = () => useSyncExternalStore(subscribe, () => musicOn);
