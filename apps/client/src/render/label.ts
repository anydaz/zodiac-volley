import { Text, type TextStyleFontWeight } from 'pixi.js';

/** Outline colour of all in-game text (prototype `text()` helper). */
export const TEXT_OUTLINE = '#2b2b4a';
export const GAME_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export type LabelAlign = 'left' | 'center' | 'right';

/** Outlined game text, anchored by `align` horizontally and centred vertically. */
export function createLabel(
  size: number,
  fill: string,
  align: LabelAlign = 'center',
  weight: TextStyleFontWeight = '800',
): Text {
  const label = new Text({
    text: '',
    style: {
      fontFamily: GAME_FONT,
      fontWeight: weight,
      fontSize: size,
      fill,
      stroke: { color: TEXT_OUTLINE, width: Math.max(3, size / 7), join: 'round' },
      align,
    },
  });
  label.anchor.set(align === 'left' ? 0 : align === 'right' ? 1 : 0.5, 0.5);
  return label;
}

/** Sets text only when it changed: Pixi re-rasterises a Text on every change. */
export function setLabel(label: Text, text: string): void {
  if (label.text !== text) label.text = text;
}
