// Where saved records physically live. Today that is the browser's localStorage; tests and
// browsers that block storage get an in-memory store instead, so the games never have to
// care. A later server-backed sync sits on top of records (see docs/saves.md), not here.

/** A tiny synchronous key-value store. Every method swallows its own errors. */
export interface KeyValueStore {
  get(key: string): string | null;
  /** False when the write failed (storage full or blocked). */
  set(key: string, value: string): boolean;
  remove(key: string): void;
  /** Every key in the store, for listing and clean-up. */
  keys(): string[];
}

/** Keeps everything in a Map. Used in tests, and when the browser blocks localStorage. */
export class MemoryStore implements KeyValueStore {
  private readonly data = new Map<string, string>();

  get(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  set(key: string, value: string): boolean {
    this.data.set(key, value);
    return true;
  }

  remove(key: string): void {
    this.data.delete(key);
  }

  keys(): string[] {
    return [...this.data.keys()];
  }
}

/** Wraps a Web Storage object (localStorage). Private mode or a full quota never throws. */
export class WebStorageStore implements KeyValueStore {
  constructor(private readonly storage: Storage) {}

  get(key: string): string | null {
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  set(key: string, value: string): boolean {
    try {
      this.storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      this.storage.removeItem(key);
    } catch {
      // Blocked storage: nothing to remove.
    }
  }

  keys(): string[] {
    try {
      const out: string[] = [];
      for (let i = 0; i < this.storage.length; i++) {
        const k = this.storage.key(i);
        if (k !== null) out.push(k);
      }
      return out;
    } catch {
      return [];
    }
  }
}

let active: KeyValueStore | null = null;

/** localStorage when it works, otherwise memory (the save then lasts for this visit only). */
function detect(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    if (ls) {
      const probe = '__toyhouse_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return new WebStorageStore(ls);
    }
  } catch {
    // Safari private mode and blocked cookies land here.
  }
  return new MemoryStore();
}

export function getStore(): KeyValueStore {
  active ??= detect();
  return active;
}

/** Swap the backing store. Tests use it with a MemoryStore. */
export function setStore(store: KeyValueStore | null): void {
  active = store;
}
