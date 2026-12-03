import { describe, expect, it } from 'vitest';

import { characterIdFromPath, isExportStale } from './aseprite-export.ts';

describe('characterIdFromPath', () => {
  it('reads the id from an .aseprite path', () => {
    expect(characterIdFromPath('/repo/art/characters/snake.aseprite')).toBe('snake');
  });

  it('ignores other files Aseprite or the OS may write', () => {
    expect(characterIdFromPath('/repo/art/characters/.DS_Store')).toBeNull();
    expect(characterIdFromPath('/repo/art/characters/ox.png')).toBeNull();
  });
});

describe('isExportStale', () => {
  it('is stale when there is no export yet', () => {
    expect(isExportStale(100, null)).toBe(true);
  });

  it('is stale when the source was saved after the export', () => {
    expect(isExportStale(200, 100)).toBe(true);
  });

  it('is fresh when the export is newer than the source', () => {
    expect(isExportStale(100, 200)).toBe(false);
  });
});
