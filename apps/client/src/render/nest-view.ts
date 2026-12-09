import { netPostTopYOf, netTopYOf, type SimState } from '@zodiac/sim';
import { Graphics, type Container } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';

// A Rooster's straw-and-twig nest on the net top, in chunky pixels (one art px = SPRITE_SCALE
// world px), drawn in code.
const OUTLINE = '#2b1d14';
const STRAW_DARK = '#a8772f';
const STRAW = '#d9a845';
const STRAW_LIGHT = '#f3d27a';
const TWIG = '#6b4423';
/** Half the nest's width at its rim and at its base, art px: a bowl. */
const RIM_HALF_ART_PX = 14;
const BASE_HALF_ART_PX = 8;
/** Twigs poking out of the sides: art px down from the rim, and how far they stick out. */
const TWIGS = [
  { row: 2, out: 3 },
  { row: 5, out: 2 },
] as const;

export type NestView = {
  draw: (state: SimState) => void;
  destroy: () => void;
};

const px = (artPx: number): number => artPx * SPRITE_SCALE;
const snap = (worldPx: number): number => Math.round(worldPx / SPRITE_SCALE) * SPRITE_SCALE;

/** Straw colour of a row: a fixed weave pattern, so redraws don't flicker. */
const strawAt = (row: number, col: number): string => {
  const k = (row * 3 + col * 5) % 7;
  return k < 2 ? STRAW_LIGHT : k < 5 ? STRAW : STRAW_DARK;
};

/**
 * Draws a Rooster's nest between the net top and its feet while the sim says the nest is up
 * (the net is taller there), following the net when it moves or rises. Hidden otherwise.
 */
export function createNestView(layer: Container): NestView {
  const g = new Graphics();
  g.visible = false;
  // In front of the net, behind the players: the Rooster stands in it.
  layer.addChildAt(g, 0);
  let drawnHeight = -1;

  const redraw = (height: number): void => {
    g.clear();
    const rows = Math.max(1, Math.round(height / SPRITE_SCALE));
    const halfAt = (row: number): number =>
      Math.round(RIM_HALF_ART_PX + ((BASE_HALF_ART_PX - RIM_HALF_ART_PX) * row) / rows);
    // Pivot at the net top's centre: rows go up from 0 to -height.
    for (let row = 0; row < rows; row++) {
      const half = halfAt(row);
      const y = -px(rows - row);
      g.rect(-px(half + 1), y, px(half * 2 + 2), px(1)).fill(OUTLINE);
      for (let col = -half; col < half; col += 2) {
        g.rect(px(col), y, px(Math.min(2, half - col)), px(1)).fill(strawAt(row, col));
      }
    }
    // A dark rim line where the Rooster sits in, and twigs poking out of the sides.
    const rim = halfAt(0);
    g.rect(-px(rim - 2), -px(rows), px((rim - 2) * 2), px(1)).fill(STRAW_DARK);
    for (const twig of TWIGS) {
      if (twig.row >= rows) continue;
      const half = halfAt(twig.row);
      const y = -px(rows - twig.row);
      g.rect(-px(half + 1 + twig.out), y, px(twig.out), px(1)).fill(TWIG);
      g.rect(px(half + 1), y + px(1), px(twig.out), px(1)).fill(TWIG);
    }
  };

  return {
    draw: (state) => {
      const postTop = netPostTopYOf(state);
      const height = postTop - netTopYOf(state);
      g.visible = height > 0;
      if (height <= 0) return;
      if (height !== drawnHeight) {
        drawnHeight = height;
        redraw(height);
      }
      g.position.set(snap(state.net.x), snap(postTop));
    },
    destroy: () => g.destroy(),
  };
}
