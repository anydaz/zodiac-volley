/** One glyph cell of the exported HUD font, as tools/aseprite/art/font.lua lays it out. */
export type FontCell = {
  readonly char: string;
  /** Cell in the fill half of the image: the glyph plus a 1 px outline margin. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

/** A run of lit pixels in one glyph row, in font px from the glyph's left edge and top row. */
export type PixelRun = { readonly x: number; readonly row: number; readonly length: number };

export type GlyphShape = {
  readonly char: string;
  /** Glyph width in font px (the cell without its outline margin). */
  readonly width: number;
  readonly runs: readonly PixelRun[];
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Glyph cells from the export's `U+XXXX` slices. Throws on bad data. */
export function parseCells(data: unknown): FontCell[] {
  if (!isRecord(data) || !isRecord(data.meta) || !Array.isArray(data.meta.slices)) {
    throw new Error('font.json: meta.slices missing (export with --list-slices)');
  }
  return (data.meta.slices as unknown[]).map((slice, i) => {
    const key = isRecord(slice) && Array.isArray(slice.keys) ? slice.keys[0] : undefined;
    const b = isRecord(key) ? key.bounds : undefined;
    const name = isRecord(slice) ? slice.name : undefined;
    const code = typeof name === 'string' ? /^U\+([0-9A-F]{4,6})$/.exec(name)?.[1] : undefined;
    if (!code || !isRecord(b) || !isNumber(b.x) || !isNumber(b.y)) {
      throw new Error(`font.json: slices[${i}] needs a U+XXXX name and bounds`);
    }
    if (!isNumber(b.w) || !isNumber(b.h)) throw new Error(`font.json: slices[${i}] bounds`);
    return { char: String.fromCodePoint(parseInt(code, 16)), x: b.x, y: b.y, w: b.w, h: b.h };
  });
}

/** The lit pixels of one cell, merged into horizontal runs. `isLit` reads the image. */
export function glyphShape(cell: FontCell, isLit: (x: number, y: number) => boolean): GlyphShape {
  const width = cell.w - 2;
  const runs: PixelRun[] = [];
  for (let row = 0; row < cell.h - 2; row++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const lit = x < width && isLit(cell.x + 1 + x, cell.y + 1 + row);
      if (lit && start < 0) start = x;
      if (!lit && start >= 0) {
        runs.push({ x: start, row, length: x - start });
        start = -1;
      }
    }
  }
  return { char: cell.char, width, runs };
}
