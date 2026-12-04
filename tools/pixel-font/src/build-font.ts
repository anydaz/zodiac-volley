import opentype from 'opentype.js';

import type { GlyphShape } from './glyphs.ts';

/** Font units per font px. With 1000 units per em, CSS font-size 10px draws 1 px per pixel. */
export const UNITS_PER_PIXEL = 100;
const UNITS_PER_EM = 1000;
/** Glyph rows above the baseline (caps are rows 0 to 6). */
const CAP_ROWS = 7;
/** Empty columns after each glyph. */
const LETTER_SPACING = 1;

/** A web font (OpenType/CFF) drawing every pixel as a square, so CSS text matches the HUD. */
export function buildFont(shapes: readonly GlyphShape[], familyName: string): ArrayBuffer {
  const P = UNITS_PER_PIXEL;
  const notdef = new opentype.Glyph({
    name: '.notdef',
    advanceWidth: 6 * P,
    path: new opentype.Path(),
  });
  const glyphs = shapes.map((shape) => {
    const path = new opentype.Path();
    for (const run of shape.runs) {
      const left = run.x * P;
      const right = (run.x + run.length) * P;
      const top = (CAP_ROWS - run.row) * P;
      const bottom = top - P;
      // Every square wound the same way: they never overlap, so any fill rule fills them.
      path.moveTo(left, bottom);
      path.lineTo(left, top);
      path.lineTo(right, top);
      path.lineTo(right, bottom);
      path.close();
    }
    const code = shape.char.codePointAt(0) ?? 0;
    return new opentype.Glyph({
      name: `uni${code.toString(16).toUpperCase().padStart(4, '0')}`,
      unicode: code,
      advanceWidth: (shape.width + LETTER_SPACING) * P,
      path,
    });
  });
  const font = new opentype.Font({
    familyName,
    styleName: 'Regular',
    unitsPerEm: UNITS_PER_EM,
    ascender: 8 * P,
    descender: -2 * P,
    glyphs: [notdef, ...glyphs],
  });
  return font.toArrayBuffer();
}
