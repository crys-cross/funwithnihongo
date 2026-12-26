import { type Instruments, makeInstruments } from './instruments.ts';

/**
 * Festival music (祭囃子), played live from the patterns below. Four players: drums always,
 * then a hand bell, strings and a flute as the player's streak grows.
 */

export type Layer = 'drums' | 'bell' | 'strings' | 'flute';
const joins: [Layer, streak: number][] = [['drums', 0], ['bell', 3], ['strings', 6], ['flute', 10]];
export const layersAt = (streak: number): Layer[] => joins.filter(([, from]) => streak >= from).map(([layer]) => layer);

export type Mood =
  | { at: 'rest' }
  /** `away` counts stalls from the open one. Positive means it's to the left. */
  | { at: 'street'; away: number }
  /** `closing` is the last ten seconds. */
  | { at: 'round'; streak: number; closing: boolean };

/** Beats a minute. */
export const tempo = (mood: Mood) => (mood.at === 'round' ? (mood.closing ? 152 : 118) : 104);

// Every beat is split in three, which gives the shuffle. A bar is four beats, so twelve ticks.
const BAR = 12;
const PHRASE = BAR * 2;

// D is a hit on the big drum's skin, d a softer one, t the small drum, r a quiet small-drum stroke.
const pulse = { big: 'D.....d.....D.....d..d..', small: '..r..r..r..r..r..r..r.rr' };
const full = [
  { big: 'D.....D..d..D..d..D.....', small: 't.rt.rt.rtrrt.rt.rt.rtrt' },
  { big: 'D.....D..d..D..D..D.dD.d', small: 't.rt.rt.rtrrtrrt.rtttttt' },
];
// C rings, c is stopped with the palm.
const bells = ['C.cC.ccccC.c', 'C.cC.cC.cccc'];

/** [tick, step along the scale] */
const riffs: [number, number][][] = [
  [[0, 0], [3, 3], [5, 3], [6, 2], [9, 3], [11, 1], [12, 0], [15, 2], [17, 3], [18, 4], [20, 3], [21, 2]],
  [[0, -2], [3, 2], [5, 2], [6, 3], [9, 2], [11, 1], [12, 0], [15, 3], [17, 2], [18, 1], [20, 1], [21, 0]],
];

/** [tick, length in ticks, step, and sometimes a grace note to flick down from] */
type Tune = [tick: number, length: number, step: number, grace?: number][];
const A: Tune = [[0, 5, 8, 9], [5, 1, 9], [6, 3, 8], [9, 2, 7], [11, 1, 6], [12, 5, 5, 6], [17, 1, 6], [18, 3, 7], [21, 3, 8]];
const B: Tune = [[0, 5, 10], [5, 1, 9], [6, 2, 8, 9], [8, 1, 7], [9, 3, 8], [12, 9, 8, 9]];
const C: Tune = [[0, 2, 7, 8], [2, 1, 8], [3, 2, 7], [5, 1, 6], [6, 5, 5], [11, 1, 6], [12, 2, 7, 8], [14, 1, 6], [15, 2, 5], [17, 1, 4], [18, 5, 3]];
const D: Tune = [[0, 3, 5], [3, 2, 6], [5, 1, 7], [6, 3, 8, 9], [9, 2, 7], [11, 1, 6], [12, 9, 5, 6]];
const song: (Tune | null)[] = [A, B, A, D, C, B, C, D, null, null];

const levels: Record<Layer, number> = { drums: 1, bell: 0.8, strings: 0.9, flute: 1 };

export class Music {
  private ctx: BaseAudioContext;
  private players = {} as Record<Layer, { kit: Instruments; gain: GainNode }>;
  private bus: GainNode;
  private far: BiquadFilterNode;
  private pan: StereoPannerNode;
  private mood: Mood = { at: 'rest' };
  private tick = 0;
  private next = 0;

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.far = ctx.createBiquadFilter();
    this.far.type = 'lowpass';
    this.far.frequency.value = 16_000;
    this.pan = ctx.createStereoPanner();
    this.bus.connect(this.far).connect(this.pan).connect(output);

    // A little of the street's echo.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.19;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    const again = ctx.createGain();
    again.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    this.bus.connect(delay).connect(damp).connect(wet).connect(this.pan);
    damp.connect(again).connect(delay);

    for (const [layer] of joins) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.bus);
      this.players[layer] = { kit: makeInstruments(ctx, [gain]), gain };
    }
  }

  /** Changes what's playing. Players join and leave smoothly, and a new place starts the tune again. */
  set(mood: Mood) {
    const { currentTime: now } = this.ctx;
    if (mood.at !== this.mood.at) { this.tick = 0; this.next = now + 0.06; }
    this.mood = mood;
    const glide = (param: AudioParam, value: number, slow: number) => param.setTargetAtTime(value, now, slow);
    const distance = mood.at === 'street' ? Math.abs(mood.away) : 0;
    glide(this.bus.gain, mood.at === 'rest' ? 0 : mood.at === 'street' ? 0.34 / (1 + distance * 1.1) : 0.5, mood.at === 'rest' ? 0.12 : 0.35);
    glide(this.far.frequency, distance ? 2600 / distance : 16_000, 0.35);
    glide(this.pan.pan, mood.at === 'street' ? Math.max(-0.85, Math.min(0.85, -mood.away * 0.5)) : 0, 0.35);
    const playing: Layer[] = mood.at === 'round' ? layersAt(mood.streak) : joins.map(([layer]) => layer);
    for (const [layer] of joins) glide(this.players[layer].gain.gain, playing.includes(layer) ? levels[layer] : 0, playing.includes(layer) ? 0.08 : 0.25);
  }

  /** Plays everything due before this time on the audio clock. Call it often, a little ahead. */
  play(until: number) {
    if (this.mood.at === 'rest') return;
    // After a pause, carry on from now instead of rushing through what was missed.
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.02;
    const length = 60 / tempo(this.mood) / 3;
    for (; this.next < until; this.next += length) this.step(this.tick++, this.next - this.ctx.currentTime, length);
  }

  private step(tick: number, at: number, length: number) {
    const { drums, bell, strings, flute } = this.players;
    const phrase = Math.floor(tick / PHRASE);
    const t = tick % PHRASE;
    const light = this.mood.at === 'round' && this.mood.streak < 3 && !this.mood.closing;
    const soft = 0.9 + Math.random() * 0.2;

    const beat = light ? pulse : full[phrase % 4 === 3 ? 1 : 0]!;
    const big = beat.big[t];
    if (big === 'D') drums.kit.taiko({ at, volume: 0.62 * soft });
    if (big === 'd') drums.kit.taiko({ at, volume: 0.34 * soft });
    const small = beat.small[t];
    if (small === 't') drums.kit.shime({ at, volume: 0.2 * soft, pan: 0.25 });
    if (small === 'r') drums.kit.shime({ at, volume: 0.09 * soft, pan: 0.25 });

    const ring = bells[phrase % 2]![tick % BAR];
    if (ring !== '.') bell.kit.bell(ring === 'C', { at, volume: (ring === 'C' ? 0.075 : 0.05) * soft, pan: -0.35 });

    for (const [when, step] of riffs[phrase % 2]!) if (when === t) strings.kit.pluck(step, { at, volume: 0.36 * soft, pan: 0.15 });

    for (const [when, ticks, step, grace] of song[phrase % song.length] ?? []) {
      if (when === t) flute.kit.flute(step, ticks * length * 0.94, { at, volume: 0.17, pan: -0.1 }, grace);
    }
  }
}
