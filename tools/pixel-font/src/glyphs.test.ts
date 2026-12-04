import { describe, expect, it } from 'vitest';

import { glyphShape, parseCells } from './glyphs.ts';

describe('glyphShape', () => {
  it('merges each row into runs, inside the outline margin', () => {
    // A 3-wide glyph: row 0 "# #", row 1 "###" (cell 5×4 with its margin).
    const lit = new Set(['1,1', '3,1', '1,2', '2,2', '3,2']);
    const shape = glyphShape({ char: 'H', x: 0, y: 0, w: 5, h: 4 }, (x, y) => lit.has(`${x},${y}`));
    expect(shape).toEqual({
      char: 'H',
      width: 3,
      runs: [
        { x: 0, row: 0, length: 1 },
        { x: 2, row: 0, length: 1 },
        { x: 0, row: 1, length: 3 },
      ],
    });
  });
});

describe('parseCells', () => {
  it('reads code-point slices', () => {
    const data = {
      meta: { slices: [{ name: 'U+2192', keys: [{ bounds: { x: 1, y: 2, w: 7, h: 11 } }] }] },
    };
    expect(parseCells(data)).toEqual([{ char: '→', x: 1, y: 2, w: 7, h: 11 }]);
  });

  it('needs slices', () => {
    expect(() => parseCells({ meta: {} })).toThrow(/slices/);
  });
});
