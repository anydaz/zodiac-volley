import { Container, Sprite } from 'pixi.js';

import { glyphRun, layoutRun, type PixelFont } from '../assets/pixel-font';

export type TextAlign = 'left' | 'center' | 'right';

export type PixelTextOptions = {
  /** World px per font px: 2 matches the court and characters, 4 for big numbers. */
  readonly scale?: number;
  readonly color?: string;
  readonly align?: TextAlign;
};

/** A line of HUD text in the pixel font. */
export type PixelText = {
  /** Position it here: `align` picks the horizontal anchor; it is centred on the caps. */
  readonly root: Container;
  /** Sets the text; rebuilds only when it changed. */
  set: (text: string) => void;
  setColor: (color: string) => void;
  destroy: () => void;
};

/** Font px from the cell top to the middle of the caps (rows 1 to 7 under the margin). */
const CAP_MIDDLE = 4;

/**
 * Outlined pixel text (tools/aseprite/art/font.lua): every glyph's baked outline is drawn
 * under every fill, so neighbours never cover each other. Fills are white, tinted `color`.
 */
export function createPixelText(font: PixelFont, options: PixelTextOptions = {}): PixelText {
  const { scale = 2, align = 'center' } = options;
  let color = options.color ?? '#ffffff';
  let text = '';
  const root = new Container();
  const outlines = new Container();
  const fills = new Container();
  for (const layer of [outlines, fills]) layer.scale.set(scale);
  root.addChild(outlines, fills);

  const sprite = (layer: Container, i: number): Sprite => {
    const existing = layer.children[i];
    if (existing instanceof Sprite) return existing;
    const s = new Sprite();
    s.roundPixels = true;
    layer.addChild(s);
    return s;
  };

  const rebuild = (): void => {
    const run = glyphRun(text, (ch) => font.glyphs.has(ch)).map(({ ch }) => font.glyphs.get(ch));
    const glyphs = run.filter((g) => g !== undefined);
    const { xs, width } = layoutRun(glyphs.map((g) => g.width));
    const left = align === 'left' ? 0 : align === 'right' ? -width : -Math.floor(width / 2);
    glyphs.forEach((glyph, i) => {
      const x = left + (xs[i] ?? 0);
      const outline = sprite(outlines, i);
      outline.texture = glyph.outline;
      outline.position.set(x, -CAP_MIDDLE);
      outline.visible = true;
      const fill = sprite(fills, i);
      fill.texture = glyph.fill;
      fill.tint = color;
      fill.position.set(x, -CAP_MIDDLE);
      fill.visible = true;
    });
    for (const layer of [outlines, fills]) {
      for (let i = glyphs.length; i < layer.children.length; i++) {
        const child = layer.children[i];
        if (child) child.visible = false;
      }
    }
  };

  return {
    root,
    set: (next) => {
      if (next === text) return;
      text = next;
      rebuild();
    },
    setColor: (next) => {
      if (next === color) return;
      color = next;
      for (const child of fills.children) if (child instanceof Sprite) child.tint = color;
    },
    destroy: () => root.destroy({ children: true }),
  };
}
