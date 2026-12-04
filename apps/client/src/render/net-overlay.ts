import { constants } from '@zodiac/sim';
import { Container } from 'pixi.js';

import type { PixelFont } from '../assets/pixel-font';
import { createPixelText, type PixelText } from './pixel-text';

const { WORLD_HEIGHT } = constants;
const LINE_HEIGHT_PX = 14;
const MARGIN_PX = 8;
const COLOR = '#9dffb0';

export type NetOverlay = {
  /** Shows these lines (bottom-left, above the sand edge); `null` hides the overlay. */
  draw: (lines: readonly string[] | null) => void;
  destroy: () => void;
};

/** Rollback debug readout (P3.7): plain text lines, formatted by the caller. */
export function createNetOverlay(layer: Container, font: PixelFont): NetOverlay {
  const root = new Container();
  layer.addChild(root);
  const texts: PixelText[] = [];

  return {
    draw: (lines) => {
      root.visible = lines !== null;
      if (lines === null) return;
      while (texts.length < lines.length) {
        const text = createPixelText(font, { scale: 1, align: 'left', color: COLOR });
        root.addChild(text.root);
        texts.push(text);
      }
      const top = WORLD_HEIGHT - MARGIN_PX - lines.length * LINE_HEIGHT_PX;
      texts.forEach((text, i) => {
        const line = lines[i];
        text.root.visible = line !== undefined;
        text.set(line ?? '');
        text.root.position.set(MARGIN_PX, top + i * LINE_HEIGHT_PX + LINE_HEIGHT_PX / 2);
      });
    },
    destroy: () => {
      for (const text of texts) text.destroy();
      root.destroy();
    },
  };
}
