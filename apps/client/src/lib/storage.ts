/** The slice of `Storage` we use (an in-memory fake in tests). */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Reads a JSON value and validates it. Returns `null` when it's missing, unreadable or fails
 * `parse` (keys are versioned, so an old format is simply ignored).
 */
export function loadJson<T>(
  store: KeyValueStore,
  key: string,
  parse: (value: unknown) => T | null,
): T | null {
  let raw: string | null;
  try {
    raw = store.getItem(key);
  } catch (error) {
    console.warn(`storage: can't read ${key}`, error);
    return null;
  }
  if (raw === null) return null;
  try {
    return parse(JSON.parse(raw));
  } catch (error) {
    console.warn(`storage: ignoring corrupt ${key}`, error);
    return null;
  }
}

/** Writes a JSON value; storage being full or blocked (private mode) is logged, not fatal. */
export function saveJson(store: KeyValueStore, key: string, value: unknown): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`storage: can't save ${key}`, error);
  }
}

/** A `KeyValueStore` in memory, for tests and when `localStorage` is unavailable. */
export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
