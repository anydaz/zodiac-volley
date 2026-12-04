import { get } from 'svelte/store';
import { describe, expect, it } from 'vitest';

import { DEFAULT_BINDINGS } from '../input/bindings';
import { memoryStore } from '../lib/storage';
import { BINDINGS_STORAGE_KEY, createBindingsStore } from './bindings';

describe('createBindingsStore', () => {
  it('starts with the default bindings', () => {
    expect(get(createBindingsStore(memoryStore()))).toEqual(DEFAULT_BINDINGS);
  });

  it('persists a rebind and loads it next time', () => {
    const storage = memoryStore();
    createBindingsStore(storage).rebind(1, 'up', 'KeyI');
    const reloaded = createBindingsStore(storage);
    expect(reloaded.get().players[1].keys.up).toEqual(['KeyI']);
  });

  it('notifies subscribers', () => {
    const store = createBindingsStore(memoryStore());
    const seen: string[][] = [];
    store.subscribe((b) => seen.push([...b.players[0].keys.hit]));
    store.rebind(0, 'hit', 'KeyJ');
    expect(seen).toEqual([['KeyZ', 'Space'], ['KeyJ']]);
  });

  it('falls back to defaults when stored data is corrupt', () => {
    const storage = memoryStore();
    storage.setItem(BINDINGS_STORAGE_KEY, '{not json');
    expect(createBindingsStore(storage).get()).toEqual(DEFAULT_BINDINGS);
  });

  it('resets to the defaults', () => {
    const store = createBindingsStore(memoryStore());
    store.rebind(0, 'left', 'KeyQ');
    store.reset();
    expect(store.get()).toEqual(DEFAULT_BINDINGS);
  });
});
