import { HEALTH_PATH, ROOM_PATH } from '../../shared/protocol.ts';

/** The live site's race server, set in netlify.toml. Empty when the computer serving the page runs the races too. */
const remote = () => import.meta.env.VITE_RACE_SERVER as string | undefined;

/** The live server sleeps when nobody has raced for a while, and takes about a minute to wake. */
export const canSleep = () => Boolean(remote());

export const roomAddress = () => new URL(ROOM_PATH, remote() || `${location.protocol}//${location.host}`).href.replace(/^http/, 'ws');

/** Starts waking the server before anyone needs it. It doesn't matter if this fails: joining a race wakes it too. */
export function wakeRaceServer() {
  if (canSleep()) void fetch(new URL(HEALTH_PATH, remote()), { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
}
