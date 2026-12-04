import { Assets, Rectangle, Texture } from 'pixi.js';

import fontData from './hud/font.json';
import fontImageUrl from './hud/font.png';

// The font export comes from tools/aseprite/draw-hud.sh / export-hud.sh; never edit by hand.

/** One glyph cell in art px: the glyph plus a 1 px outline margin on every side. */
export type GlyphCell = { x: number; y: number; w: number; h: number };

export type FontLayout = {
  /** Cells by character, in the fill half of the image. */
  readonly cells: ReadonlyMap<string, GlyphCell>;
  /** Where the outline half starts: each glyph's outline is its cell this far lower. */
  readonly outlineOffsetY: number;
  /** Cell height (9 glyph rows + 2 outline rows). */
  readonly cellHeight: number;
};

export type PixelGlyph = {
  readonly fill: Texture;
  readonly outline: Texture;
  /** Cell width in art px, outline margin included. */
  readonly width: number;
};

export type PixelFont = {
  readonly glyphs: ReadonlyMap<string, PixelGlyph>;
  /** Cell height in art px, outline margin included. */
  readonly cellHeight: number;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads the glyph slices (`U+XXXX`) of the font export. Throws on bad data. */
export function parseFontLayout(data: unknown, source = 'hud/font.json'): FontLayout {
  if (!isRecord(data) || !isRecord(data.meta) || !Array.isArray(data.meta.slices)) {
    throw new Error(`${source}: meta.slices missing (export with --list-slices)`);
  }
  const size = data.meta.size;
  if (!isRecord(size) || !isNumber(size.h)) throw new Error(`${source}: meta.size missing`);
  const cells = new Map<string, GlyphCell>();
  let cellHeight = 0;
  for (const [i, slice] of (data.meta.slices as unknown[]).entries()) {
    const key = isRecord(slice) && Array.isArray(slice.keys) ? slice.keys[0] : undefined;
    const b = isRecord(key) ? key.bounds : undefined;
    const name = isRecord(slice) ? slice.name : undefined;
    const match = typeof name === 'string' ? /^U\+([0-9A-F]{4,6})$/.exec(name) : null;
    if (!match?.[1] || !isRecord(b) || !isNumber(b.x) || !isNumber(b.y)) {
      throw new Error(`${source}: slices[${i}] needs a U+XXXX name and bounds`);
    }
    if (!isNumber(b.w) || !isNumber(b.h)) throw new Error(`${source}: slices[${i}] bounds`);
    cells.set(String.fromCodePoint(parseInt(match[1], 16)), { x: b.x, y: b.y, w: b.w, h: b.h });
    cellHeight = Math.max(cellHeight, b.h);
  }
  return { cells, outlineOffsetY: size.h / 2, cellHeight };
}

/** Glyphs drawn for a string; characters the font lacks become `?`. */
export function glyphRun(
  text: string,
  has: (ch: string) => boolean,
): { ch: string; known: boolean }[] {
  return [...text].map((ch) => (has(ch) ? { ch, known: true } : { ch: '?', known: false }));
}

/**
 * Left x (art px) of each glyph cell and the run's width. Glyphs keep 1 px apart, so
 * neighbouring cells share their outline column.
 */
export function layoutRun(widths: readonly number[]): { xs: number[]; width: number } {
  const xs: number[] = [];
  let x = 0;
  for (const w of widths) {
    xs.push(x);
    x += w - 1;
  }
  return { xs, width: widths.length === 0 ? 0 : x + 1 };
}

export async function loadPixelFont(): Promise<PixelFont> {
  const layout = parseFontLayout(fontData as unknown);
  const base = await Assets.load<Texture>(fontImageUrl);
  const glyphs = new Map<string, PixelGlyph>();
  for (const [ch, c] of layout.cells) {
    glyphs.set(ch, {
      fill: new Texture({ source: base.source, frame: new Rectangle(c.x, c.y, c.w, c.h) }),
      outline: new Texture({
        source: base.source,
        frame: new Rectangle(c.x, c.y + layout.outlineOffsetY, c.w, c.h),
      }),
      width: c.w,
    });
  }
  return { glyphs, cellHeight: layout.cellHeight };
}
