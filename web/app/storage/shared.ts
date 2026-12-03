// Records shared by every toy-house game: who is playing and their general settings.

import { defineRecord, isObject } from './record';

export interface PlayerRecord {
  name: string;
}

/** The player's name, picked once on the home screen. */
export const playerRecord = defineRecord<PlayerRecord>({
  key: 'player',
  version: 1,
  parse: (d) => (isObject(d) && typeof d.name === 'string' && d.name.trim() ? { name: d.name } : null),
  legacy: [{ key: 'toyhouse.username', read: (raw) => ({ name: raw }) }],
});

export interface SettingsRecord {
  muted: boolean;
}

export const DEFAULT_SETTINGS: SettingsRecord = { muted: false };

/** Settings that hold across games. Add fields with a default; no version bump needed. */
export const settingsRecord = defineRecord<SettingsRecord>({
  key: 'settings',
  version: 1,
  parse: (d) => (isObject(d) ? { muted: d.muted === true } : null),
});
