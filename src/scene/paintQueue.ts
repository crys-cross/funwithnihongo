import type { LayerName, Tier } from './paintSpec.ts';

/** What the player sees first goes first. */
const NEAREST: LayerName[] = ['stall', 'houses', 'stone', 'shrine', 'clouds', 'people', 'hill'];
/** Behind a game there's only sky, so the rest can wait until the player is back on the street. */
const SKY: LayerName[] = ['clouds'];

export const nextLayer = (done: ReadonlySet<LayerName>, playing: boolean) => (playing ? SKY : NEAREST).find((name) => !done.has(name));

/** A phone, whichever way it's held. */
export const isPhone = (shortSide: number) => shortSide <= 600;
export const tierFor = (shortSide: number, largestTexture: number): Tier => (isPhone(shortSide) || largestTexture < 2048 ? 'phone' : 'desktop');

const FADE = 0.3;
/** How much of a layer shows after this many more seconds, from 0 to 1. With animation off, all of it at once. */
export const shownAfter = (shown: number, seconds: number, still: boolean) => (still ? 1 : Math.min(1, shown + Math.min(seconds, 0.05) / FADE));

/** How long to wait for one image before moving on, in milliseconds. */
const PATIENCE = 30_000;

type Work<T> = {
  /** Undefined if the image can't be had. */
  load: (name: LayerName, signal: AbortSignal) => Promise<T | undefined>;
  show: (name: LayerName, image: T) => void;
  /** Frees an image that nobody is waiting for anymore. */
  drop: (image: T) => void;
  /** Waits for the next frame, so no two images ever land in the same one. */
  rest?: () => Promise<unknown>;
};
type Job = { name: LayerName; stop: AbortController };

/** Fetches the painted layers one at a time. One that fails or takes too long is skipped, and tried again when the player is next back on the street. */
export function paintQueue<T>({ load, show, drop, rest }: Work<T>) {
  const done = new Set<LayerName>();
  const failed = new Set<LayerName>();
  let playing = false;
  let stopped = false;
  let job: Job | null = null;

  const giveUp = ({ name, stop }: Job) => {
    done.delete(name);
    job = null;
    stop.abort();
  };
  const step = async () => {
    const name = stopped || job ? undefined : nextLayer(done, playing);
    if (!name) return;
    const mine: Job = { name, stop: new AbortController() };
    job = mine;
    done.add(name);
    const timer = setTimeout(() => {
      giveUp(mine);
      done.add(name);
      failed.add(name);
      void step();
    }, PATIENCE);
    const image = await load(name, mine.stop.signal).catch(() => undefined);
    clearTimeout(timer);
    if (mine.stop.signal.aborted) {
      if (image !== undefined) drop(image);
      return;
    }
    try {
      if (image === undefined) failed.add(name);
      else show(name, image);
    } catch {
      failed.add(name);
    }
    job = null;
    await rest?.();
    void step();
  };
  return {
    /** Call when a game opens or closes, and once to begin. */
    go(inGame: boolean) {
      playing = inGame;
      if (job && playing && !SKY.includes(job.name)) giveUp(job);
      if (!playing) for (const name of failed) { done.delete(name); failed.delete(name); }
      void step();
    },
    stop() {
      stopped = true;
      if (job) giveUp(job);
    },
  };
}
