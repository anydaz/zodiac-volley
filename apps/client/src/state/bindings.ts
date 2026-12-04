import { writable, type Readable } from 'svelte/store';

import {
  DEFAULT_BINDINGS,
  parseBindings,
  rebindKey,
  type Action,
  type Bindings,
  type PlayerSlot,
} from '../input/bindings';
import { loadJson, saveJson, type KeyValueStore } from '../lib/storage';

/** Bump the version when the stored shape changes: old data is then ignored, not misread. */
export const BINDINGS_STORAGE_KEY = 'zodiac-volley.bindings.v1';

export type BindingsStore = Readable<Bindings> & {
  /** Current bindings, for the input module's per-tick reads. */
  get: () => Bindings;
  rebind: (slot: PlayerSlot, action: Action, code: string) => void;
  reset: () => void;
};

/** Control bindings, persisted to `store` on every change. */
export function createBindingsStore(store: KeyValueStore): BindingsStore {
  let current = loadJson(store, BINDINGS_STORAGE_KEY, parseBindings) ?? DEFAULT_BINDINGS;
  const { subscribe, set } = writable(current);
  const update = (next: Bindings): void => {
    current = next;
    saveJson(store, BINDINGS_STORAGE_KEY, next);
    set(next);
  };
  return {
    subscribe,
    get: () => current,
    rebind: (slot, action, code) => update(rebindKey(current, slot, action, code)),
    reset: () => update(DEFAULT_BINDINGS),
  };
}
