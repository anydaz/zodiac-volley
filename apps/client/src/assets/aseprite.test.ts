import { describe, expect, it } from 'vitest';

import { parseAsepriteSheet, tagFrames } from './aseprite';

const frame = (x: number, duration: number) => ({
  frame: { x, y: 0, w: 64, h: 64 },
  duration,
});

const valid = {
  frames: { a_0: frame(0, 250), a_1: frame(66, 250), a_2: frame(132, 100) },
  meta: {
    frameTags: [
      { name: 'idle', from: 0, to: 1, direction: 'forward' },
      { name: 'run', from: 2, to: 2, direction: 'forward' },
    ],
  },
};

describe('parseAsepriteSheet', () => {
  it('reads frames in export order and the tags', () => {
    const sheet = parseAsepriteSheet(valid);
    expect(sheet.frames.map((f) => f.key)).toEqual(['a_0', 'a_1', 'a_2']);
    expect(sheet.tags).toEqual([
      { name: 'idle', from: 0, to: 1 },
      { name: 'run', from: 2, to: 2 },
    ]);
  });

  it('rejects an export made without --list-tags', () => {
    expect(() => parseAsepriteSheet({ ...valid, meta: {} }, 'ox.json')).toThrow(
      'ox.json: meta.frameTags missing',
    );
  });

  it('rejects a tag that points past the last frame', () => {
    const bad = { ...valid, meta: { frameTags: [{ name: 'run', from: 2, to: 5 }] } };
    expect(() => parseAsepriteSheet(bad)).toThrow('tag "run" range 2–5 is out of bounds');
  });
});

describe('tagFrames', () => {
  it('returns the tag frames with their durations', () => {
    expect(tagFrames(parseAsepriteSheet(valid), 'idle')).toEqual([
      { key: 'a_0', durationMs: 250 },
      { key: 'a_1', durationMs: 250 },
    ]);
  });

  it('names the available tags when one is missing', () => {
    expect(() => tagFrames(parseAsepriteSheet(valid), 'spike')).toThrow('has: idle, run');
  });
});
