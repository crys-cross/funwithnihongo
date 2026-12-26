import { defaultSettings, readSettings, type Settings } from '../../../shared/deck.ts';

const KEY = 'yomise-flashcards';

/** The last settings used on this device. */
export function loadSettings(): Settings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Private mode: just don't remember. */ }
}
