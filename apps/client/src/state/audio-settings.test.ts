import { describe, expect, it } from 'vitest';

import { memoryStore } from '../lib/storage';
import {
  AUDIO_SETTINGS_STORAGE_KEY,
  createAudioSettingsStore,
  DEFAULT_AUDIO_SETTINGS,
  parseAudioSettings,
} from './audio-settings';

describe('createAudioSettingsStore', () => {
  it('starts unmuted at full volume', () => {
    expect(createAudioSettingsStore(memoryStore()).get()).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('persists mute and volume across reloads', () => {
    const storage = memoryStore();
    const settings = createAudioSettingsStore(storage);
    settings.toggleMute();
    settings.setVolume(0.4);
    expect(createAudioSettingsStore(storage).get()).toEqual({ volume: 0.4, isMuted: true });
  });

  it('keeps the volume between 0 and 1', () => {
    const settings = createAudioSettingsStore(memoryStore());
    settings.setVolume(3);
    expect(settings.get().volume).toBe(1);
    settings.setVolume(-1);
    expect(settings.get().volume).toBe(0);
  });

  it('ignores corrupt stored settings', () => {
    const storage = memoryStore();
    storage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify({ volume: 'loud' }));
    expect(createAudioSettingsStore(storage).get()).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
});

describe('parseAudioSettings', () => {
  it('clamps an out-of-range volume', () => {
    expect(parseAudioSettings({ volume: 2, isMuted: false })).toEqual({
      volume: 1,
      isMuted: false,
    });
  });
});
