// One saved thing (the player's name, a profile, a run in progress) is a record: a key, a
// schema version, a way to upgrade old saves, and a check that the data still makes sense.
// Every record is written as an envelope, { v, savedAt, data }, under "toyhouse:<key>".
// See docs/saves.md for the key list and the rules for changing a record's shape.

import { getStore } from './store';

/** Every key starts with this, so our saves never collide with anything else on the domain. */
export const NAMESPACE = 'toyhouse:';

export interface Envelope<T = unknown> {
  /** Schema version of `data`. */
  v: number;
  /** ISO time of the write. */
  savedAt: string;
  data: T;
}

export interface RecordSpec<T> {
  /** Without the namespace, as "<area>:<name>", for example "brickmaze:run". */
  key: string;
  /** Bump when the shape of `data` changes, and add a migration from the old version. */
  version: number;
  /**
   * Upgrades old saves one step at a time: `migrations[n]` turns version n data into
   * version n + 1. A save with no path to `version` is dropped as unreadable.
   */
  migrations?: Record<number, (data: unknown) => unknown>;
  /** Checks the (migrated) data and returns it typed, or null to treat the save as missing. */
  parse: (data: unknown) => T | null;
  /**
   * Keys this record used before the toyhouse namespace. Read once when the record itself
   * is empty; `read` turns the old raw string into version 1 data. The old key is left in
   * place, so going back to an older build loses nothing.
   */
  legacy?: { key: string; read: (raw: string) => unknown }[];
}

export interface SavedRecord<T> {
  readonly key: string;
  load(): T | null;
  /** False when the browser refused the write (full or blocked). */
  save(data: T): boolean;
  clear(): void;
  /** When the current save was written, or null when there is none. */
  savedAt(): string | null;
}

function readEnvelope(raw: string | null): Envelope | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Envelope> | null;
    if (!parsed || typeof parsed.v !== 'number' || !('data' in parsed)) return null;
    return { v: parsed.v, savedAt: String(parsed.savedAt ?? ''), data: parsed.data };
  } catch {
    return null;
  }
}

/** Runs the migration chain from `from` up to `to`. Null when a step is missing or throws. */
export function migrate(data: unknown, from: number, to: number, migrations: RecordSpec<unknown>['migrations'] = {}): unknown | null {
  let current = data;
  for (let v = from; v < to; v++) {
    const step = migrations[v];
    if (!step) return null;
    try {
      current = step(current);
    } catch {
      return null;
    }
  }
  return current;
}

export function defineRecord<T>(spec: RecordSpec<T>): SavedRecord<T> {
  const fullKey = NAMESPACE + spec.key;

  function fromLegacy(): T | null {
    for (const old of spec.legacy ?? []) {
      const raw = getStore().get(old.key);
      if (raw === null) continue;
      let data: unknown;
      try {
        data = old.read(raw);
      } catch {
        continue;
      }
      const upgraded = migrate(data, 1, spec.version, spec.migrations);
      const parsed = upgraded === null ? null : spec.parse(upgraded);
      if (parsed !== null) {
        record.save(parsed);
        return parsed;
      }
    }
    return null;
  }

  const record: SavedRecord<T> = {
    key: fullKey,

    load() {
      const env = readEnvelope(getStore().get(fullKey));
      if (!env) return fromLegacy();
      // Written by a newer build (the player went back to an older one): leave it alone.
      if (env.v > spec.version) return null;
      const upgraded = migrate(env.data, env.v, spec.version, spec.migrations);
      if (upgraded === null) return null;
      const parsed = spec.parse(upgraded);
      // Write the upgraded shape back, so the migration runs once per save, not per load.
      if (parsed !== null && env.v < spec.version) record.save(parsed);
      return parsed;
    },

    save(data) {
      const env: Envelope<T> = { v: spec.version, savedAt: new Date().toISOString(), data };
      let json: string;
      try {
        json = JSON.stringify(env);
      } catch {
        return false;
      }
      return getStore().set(fullKey, json);
    },

    clear() {
      getStore().remove(fullKey);
    },

    savedAt() {
      return readEnvelope(getStore().get(fullKey))?.savedAt || null;
    },
  };

  return record;
}

// --- Small checks for parse functions. They keep save validation readable without a
// schema library; reach for one (valibot or zod) once records grow nested types.

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function oneOf<const T extends string>(v: unknown, options: readonly T[]): v is T {
  return typeof v === 'string' && (options as readonly string[]).includes(v);
}
