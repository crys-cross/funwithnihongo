import { useSyncExternalStore } from 'react';

/**
 * Animation is on for everyone until they turn it off here. The device's own "reduce motion"
 * setting isn't used: it's often on just to speed up the desktop, and it hid the fireworks.
 */
const STORAGE_KEY = 'yomise-motion';
const listeners = new Set<() => void>();

const stored = () => { try { return localStorage.getItem(STORAGE_KEY) !== 'off'; } catch { return true; } };

let motion = stored();
/** base.css reads this to hold the menus and cards still. */
const mark = () => { document.documentElement.dataset.motion = motion ? 'on' : 'off'; };
mark();

export function toggleMotion() {
  motion = !motion;
  try { localStorage.setItem(STORAGE_KEY, motion ? 'on' : 'off'); } catch { /* Private mode: just don't remember. */ }
  mark();
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMotion = () => useSyncExternalStore(subscribe, () => motion);
