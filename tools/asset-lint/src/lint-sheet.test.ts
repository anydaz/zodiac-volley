import { describe, expect, it } from 'vitest';

import { lintSheet, type RgbaImage } from './lint-sheet.ts';
import type { ArtSpec, CharacterArt } from './spec.ts';

const spec: ArtSpec = {
  frame: { width: 4, height: 4 },
  tags: [
    { name: 'idle', frames: [1, 2], optional: false },
    { name: 'jump', frames: [1, 1], optional: false },
    { name: 'perch', frames: [1, 1], optional: true },
  ],
  sharedColors: { outline: '#221c2b' },
  guideColor: '#ff00ff',
};

const character: CharacterArt = {
  id: 'ox',
  size: 5,
  palette: { body: ['#b39072', '#8a5a3c', '#68443c'] },
};

/** Two 4×4 frames side by side, transparent, with optional painted pixels. */
function image(
  paint: { x: number; y: number; rgba: [number, number, number, number] }[] = [],
): RgbaImage {
  const width = 8;
  const height = 4;
  const data = new Uint8Array(width * height * 4);
  for (const { x, y, rgba } of paint) data.set(rgba, (y * width + x) * 4);
  return { width, height, data };
}

const frame = (x: number, w = 4, h = 4) => ({ frame: { x, y: 0, w, h }, duration: 100 });

const sheet = (overrides: { frames?: object; frameTags?: object[] } = {}) => ({
  frames: overrides.frames ?? { ox_0: frame(0), ox_1: frame(4) },
  meta: {
    frameTags: overrides.frameTags ?? [
      { name: 'idle', from: 0, to: 0 },
      { name: 'jump', from: 1, to: 1 },
    ],
  },
});

describe('lintSheet', () => {
  it('accepts a sheet with every tag, the right frame size and palette colours only', () => {
    const img = image([
      { x: 1, y: 1, rgba: [0x8a, 0x5a, 0x3c, 255] },
      { x: 5, y: 2, rgba: [0x22, 0x1c, 0x2b, 255] },
    ]);
    expect(lintSheet('ox', sheet(), img, spec, character)).toEqual([]);
  });

  it('reports a missing required tag', () => {
    const json = sheet({ frameTags: [{ name: 'idle', from: 0, to: 1 }] });
    expect(lintSheet('ox', json, image(), spec, character)).toContain('missing tag "jump"');
  });

  it('accepts a sheet without an optional tag, and checks it when present', () => {
    expect(lintSheet('ox', sheet(), image(), spec, character)).toEqual([]);
    const json = sheet({
      frameTags: [
        { name: 'idle', from: 0, to: 0 },
        { name: 'jump', from: 1, to: 1 },
        { name: 'perch', from: 0, to: 1 },
      ],
    });
    expect(lintSheet('ox', json, image(), spec, character)).toEqual([
      'tag "perch" has 2 frames, expected 1',
    ]);
  });

  it('reports a tag with too many frames', () => {
    const json = sheet({
      frameTags: [
        { name: 'idle', from: 0, to: 0 },
        { name: 'jump', from: 0, to: 1 },
      ],
    });
    expect(lintSheet('ox', json, image(), spec, character)).toContain(
      'tag "jump" has 2 frames, expected 1',
    );
  });

  it('reports an unknown tag, which is usually a typo', () => {
    const json = sheet({
      frameTags: [
        { name: 'idle', from: 0, to: 0 },
        { name: 'jump', from: 1, to: 1 },
        { name: 'Jump', from: 1, to: 1 },
      ],
    });
    expect(lintSheet('ox', json, image(), spec, character)).toContain(
      'unknown tag "Jump" (not in spec.json; typo?)',
    );
  });

  it('reports trimmed frames', () => {
    const json = sheet({ frames: { ox_0: frame(0, 3, 4), ox_1: frame(4) } });
    expect(lintSheet('ox', json, image(), spec, character)).toContain(
      'frame ox_0: 3×4, expected 4×4 (export without --trim)',
    );
  });

  it('reports colours outside the palette with a count and the first frame', () => {
    const img = image([
      { x: 5, y: 0, rgba: [0x12, 0x34, 0x56, 255] },
      { x: 6, y: 0, rgba: [0x12, 0x34, 0x56, 255] },
    ]);
    expect(lintSheet('ox', sheet(), img, spec, character)).toEqual([
      'colour #123456 is not in the ox palette (2 px, first in ox_1)',
    ]);
  });

  it('reports the magenta guide colour separately', () => {
    const img = image([{ x: 0, y: 0, rgba: [255, 0, 255, 255] }]);
    expect(lintSheet('ox', sheet(), img, spec, character)).toEqual([
      'guide colour #ff00ff drawn outside the guide layer (1 px, first in ox_0)',
    ]);
  });

  it('reports semi-transparent pixels, which pixel art should not have', () => {
    const img = image([{ x: 0, y: 0, rgba: [0x8a, 0x5a, 0x3c, 128] }]);
    expect(lintSheet('ox', sheet(), img, spec, character)).toEqual([
      'colour #8a5a3c at 50% alpha is not in the ox palette (1 px, first in ox_0)',
    ]);
  });
});
