import type { BaseSettings } from '../../shared/games/types.ts';
import type { Kit } from './kit.ts';

const keyOf = (kit: Kit) => `yomise-${kit.id}`;

/** The last settings used for this game on this device. */
export function loadSettings(kit: Kit): BaseSettings {
  try {
    return kit.rules.readSettings(JSON.parse(localStorage.getItem(keyOf(kit)) ?? 'null')) ?? kit.rules.defaults;
  } catch {
    return kit.rules.defaults;
  }
}

export function saveSettings(kit: Kit, settings: BaseSettings) {
  try { localStorage.setItem(keyOf(kit), JSON.stringify(settings)); } catch { /* Private mode: just don't remember. */ }
}
