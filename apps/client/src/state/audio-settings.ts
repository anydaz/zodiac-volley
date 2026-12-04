import { writable, type Readable } from 'svelte/store';

import { loadJson, saveJson, type KeyValueStore } from '../lib/storage';

export type AudioSettings = {
  /** 0–1. */
  readonly volume: number;
  readonly isMuted: boolean;
};

export const AUDIO_SETTINGS_STORAGE_KEY = 'zodiac-volley.audio.v1';
export const DEFAULT_AUDIO_SETTINGS: AudioSettings = { volume: 1, isMuted: false };

/** Validates stored audio settings; `null` if unusable. */
export function parseAudioSettings(value: unknown): AudioSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const { volume, isMuted } = value as { volume?: unknown; isMuted?: unknown };
  if (typeof volume !== 'number' || !Number.isFinite(volume) || typeof isMuted !== 'boolean') {
    return null;
  }
  return { volume: Math.min(1, Math.max(0, volume)), isMuted };
}

export type AudioSettingsStore = Readable<AudioSettings> & {
  get: () => AudioSettings;
  setVolume: (volume: number) => void;
  setMuted: (isMuted: boolean) => void;
  toggleMute: () => void;
};

/** Mute and volume, persisted to `store` on every change. */
export function createAudioSettingsStore(store: KeyValueStore): AudioSettingsStore {
  let current =
    loadJson(store, AUDIO_SETTINGS_STORAGE_KEY, parseAudioSettings) ?? DEFAULT_AUDIO_SETTINGS;
  const { subscribe, set } = writable(current);
  const update = (next: AudioSettings): void => {
    current = next;
    saveJson(store, AUDIO_SETTINGS_STORAGE_KEY, next);
    set(next);
  };
  return {
    subscribe,
    get: () => current,
    setVolume: (volume) => update({ ...current, volume: Math.min(1, Math.max(0, volume)) }),
    setMuted: (isMuted) => update({ ...current, isMuted }),
    toggleMute: () => update({ ...current, isMuted: !current.isMuted }),
  };
}
