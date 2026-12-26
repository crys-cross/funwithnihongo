/**
 * The festival's instruments, all made from noise and simple waves. Effects and music share them.
 * Times are seconds from now.
 */

// The in scale (都節), which gives festival music its color.
const SCALE = [0, 1, 5, 7, 8];
const ROOT = 293.66;
/** Steps along the scale to a pitch. 0 is D4, and every fifth step is an octave. */
export const pitch = (step: number) => ROOT * 2 ** (Math.floor(step / SCALE.length) + SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length]! / 12);

type Kept = { noise: AudioBuffer; strings: Map<number, AudioBuffer> };
const kept = new WeakMap<BaseAudioContext, Kept>();

function keep(ctx: BaseAudioContext): Kept {
  let store = kept.get(ctx);
  if (!store) {
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    store = { noise, strings: new Map() };
    kept.set(ctx, store);
  }
  return store;
}

/** Karplus-Strong: a burst of noise that circulates and dulls, like a plucked silk string. */
function stringBuffer(ctx: BaseAudioContext, frequency: number): AudioBuffer {
  const { strings } = keep(ctx);
  const key = Math.round(frequency);
  const cached = strings.get(key);
  if (cached) return cached;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(rate * 1.6), rate);
  const out = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(rate / frequency));
  const ring = Float32Array.from({ length: period }, (_, i) => (Math.random() * 2 - 1) * (i < period / 3 ? 1 : 0.45));
  for (let i = 0; i < out.length; i++) {
    const at = i % period;
    out[i] = ring[at]!;
    ring[at] = 0.4965 * (ring[at]! + ring[(at + 1) % period]!);
  }
  strings.set(key, buffer);
  return buffer;
}

export type Hit = { at?: number; volume?: number; pan?: number };

/** A set of instruments that play into these outputs. */
export function makeInstruments(ctx: BaseAudioContext, outputs: AudioNode[]) {
  const output = (volume: number, pan: number) => {
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner);
    for (const out of outputs) panner.connect(out);
    return gain;
  };

  const pluck = (step: number, { at = 0, volume = 0.5, pan = 0 }: Hit = {}) => {
    const source = ctx.createBufferSource();
    source.buffer = stringBuffer(ctx, pitch(step));
    source.connect(output(volume, pan));
    source.start(ctx.currentTime + at);
  };

  const thump = (from: number, to: number, length: number, volume: number, { at = 0, pan = 0 }: Hit = {}) => {
    const when = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = output(0, pan);
    osc.frequency.setValueAtTime(from, when);
    osc.frequency.exponentialRampToValueAtTime(to, when + length * 0.6);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + length);
  };

  const hiss = (frequency: number, q: number, length: number, volume: number, { at = 0, pan = 0, type = 'bandpass' }: Hit & { type?: BiquadFilterType } = {}) => {
    const when = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = keep(ctx).noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = output(0, pan);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);
    source.connect(filter).connect(gain);
    source.start(when, Math.random() * 0.5);
    source.stop(when + length);
  };

  /** The big drum. */
  const taiko = ({ at = 0, volume = 0.9, pan = 0 }: Hit = {}) => {
    thump(150, 52, 0.55, volume, { at, pan });
    hiss(300, 0.7, 0.08, volume * 0.5, { at, pan });
  };
  /** The small, tight drum that keeps time. */
  const shime = ({ at = 0, volume = 0.3, pan = 0 }: Hit = {}) => {
    thump(420, 300, 0.09, volume, { at, pan });
    hiss(1500, 1.2, 0.05, volume * 0.8, { at, pan });
  };
  /** Two wooden blocks. */
  const clack = ({ at = 0, volume = 0.5, pan = 0 }: Hit = {}, tone = 1) => {
    hiss(1900 * tone, 9, 0.07, volume * 1.8, { at, pan });
    thump(1250 * tone, 900 * tone, 0.05, volume * 0.35, { at, pan });
  };

  /** The hand bell (摺鉦): a bright "chan" when it rings, a short "chiki" when the palm stops it. */
  const bell = (rings: boolean, { at = 0, volume = 0.12, pan = 0 }: Hit = {}) => {
    const when = ctx.currentTime + at;
    const length = rings ? 0.42 : 0.07;
    for (const [ratio, share] of [[1, 1], [1.51, 0.7], [2.17, 0.5], [2.93, 0.3]] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 1870 * ratio;
      const gain = output(0, pan);
      gain.gain.setValueAtTime(volume * share, when);
      gain.gain.exponentialRampToValueAtTime(0.0005, when + length / (0.6 + ratio * 0.4));
      osc.connect(gain);
      osc.start(when);
      osc.stop(when + length);
    }
    hiss(6500, 1.5, 0.03, volume * 0.8, { at, pan });
  };

  /** A bamboo flute: a soft tone with breath in it. It scoops up to each note, or flicks down from `grace`. */
  const flute = (step: number, length: number, { at = 0, volume = 0.16, pan = 0 }: Hit = {}, grace?: number) => {
    const when = ctx.currentTime + at;
    const end = when + length;
    const frequency = pitch(step);
    const voice = output(0, pan);
    voice.gain.setValueAtTime(0, when);
    voice.gain.linearRampToValueAtTime(volume, when + 0.035);
    voice.gain.linearRampToValueAtTime(volume * 0.78, when + Math.min(0.16, length * 0.5));
    voice.gain.linearRampToValueAtTime(volume * 0.9, Math.max(when + 0.17, end - 0.06));
    voice.gain.linearRampToValueAtTime(0, end + 0.05);

    const wobble = ctx.createOscillator();
    wobble.frequency.value = 5.3;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, when);
    depth.gain.setValueAtTime(0, when + Math.min(0.2, length));
    depth.gain.linearRampToValueAtTime(length > 0.35 ? 16 : 0, when + Math.max(0.45, length * 0.8));
    wobble.connect(depth);
    wobble.start(when);
    wobble.stop(end + 0.06);

    for (const [harmonic, share] of [[1, 1], [2, 0.2], [3, 0.09], [4, 0.025]] as const) {
      const osc = ctx.createOscillator();
      const start = grace === undefined ? frequency * 0.965 : pitch(grace);
      osc.frequency.setValueAtTime(start * harmonic, when);
      if (grace !== undefined) osc.frequency.setValueAtTime(start * harmonic, when + 0.045);
      osc.frequency.exponentialRampToValueAtTime(frequency * harmonic, when + (grace === undefined ? 0.05 : 0.065));
      depth.connect(osc.detune);
      const gain = ctx.createGain();
      gain.gain.value = share;
      osc.connect(gain).connect(voice);
      osc.start(when);
      osc.stop(end + 0.06);
    }

    const breath = ctx.createBufferSource();
    breath.buffer = keep(ctx).noise;
    breath.loop = true;
    const near = ctx.createBiquadFilter();
    near.type = 'bandpass';
    near.frequency.value = frequency * 1.02;
    near.Q.value = 5;
    const air = ctx.createGain();
    air.gain.setValueAtTime(1.5, when);
    air.gain.exponentialRampToValueAtTime(0.32, when + 0.09);
    breath.connect(near).connect(air).connect(voice);
    breath.start(when, Math.random() * 0.5);
    breath.stop(end + 0.06);
  };

  return { pluck, thump, hiss, taiko, shime, clack, bell, flute };
}
export type Instruments = ReturnType<typeof makeInstruments>;
