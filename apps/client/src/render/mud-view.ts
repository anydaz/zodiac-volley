import { constants, floorYOf, mudBathOn, type Side, type SimState } from '@zodiac/sim';
import { Graphics, type Container } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';

// A Pig's mud on the opponent's sand, in chunky pixels (one art px = SPRITE_SCALE world px).
const MUD_DARK = '#573b23';
const MUD = '#7c5432';
const MUD_WET = '#a87b52';
/** How far the goo sits above and below the floor line, px. */
const GOO_ABOVE_PX = 6;
const GOO_BELOW_PX = 16;
/** Width of one lump along the goo's top edge, px. */
const LUMP_PX = 12;
/** Frames the goo takes to splash in, and to dry up and fade once it's gone from the sim. */
const SPLASH_IN_FRAMES = 6;
const DRY_FRAMES = 30;

export type MudView = {
  /** Once per simulated frame: the goo splashes in or dries up. */
  afterStep: (state: SimState) => void;
  draw: (state: SimState) => void;
  destroy: () => void;
};

const snap = (worldPx: number): number => Math.round(worldPx / SPRITE_SCALE) * SPRITE_SCALE;

/** Lump height (0..3 art px) at lump `i`: a fixed bumpy pattern, so redraws don't flicker. */
const lumpAt = (i: number): number => ((i * 7 + 3) % 5) % 4;

/**
 * Draws brown goo over a side's sand while a Pig's mud is on it, following its floor (a Goat's
 * Mountain) and the net (an Ox's Plow). It splashes in, then dries lighter and fades out.
 */
export function createMudView(layer: Container): MudView {
  // Behind the players: it's on the sand they stand in.
  const goo = ([0, 1] as const).map(() => {
    const g = new Graphics();
    g.visible = false;
    layer.addChildAt(g, 0);
    return { g, level: 0, isWet: false, drawnKey: '' };
  });

  const redraw = (
    g: Graphics,
    minX: number,
    maxX: number,
    floorY: number,
    isWet: boolean,
  ): void => {
    g.clear();
    const top = snap(floorY - GOO_ABOVE_PX);
    const bottom = snap(floorY + GOO_BELOW_PX);
    g.rect(minX, top, maxX - minX, bottom - top).fill(isWet ? MUD : MUD_WET);
    // Lumpy top edge and wet highlights.
    for (let x = minX, i = 0; x < maxX; x += LUMP_PX, i++) {
      const h = lumpAt(i) * SPRITE_SCALE;
      const w = Math.min(LUMP_PX, maxX - x);
      if (h > 0) g.rect(x, top - h, w, h).fill(isWet ? MUD : MUD_WET);
      g.rect(x, top - h, w, SPRITE_SCALE).fill(MUD_DARK);
      if (isWet && i % 3 === 1) g.rect(x + 2, top + 4, 4, SPRITE_SCALE).fill(MUD_WET);
    }
  };

  return {
    afterStep: (state) => {
      goo.forEach((view, side) => {
        const isDown = mudBathOn(state, side as Side) !== undefined;
        view.isWet = isDown;
        view.level = isDown
          ? Math.min(1, view.level + 1 / SPLASH_IN_FRAMES)
          : Math.max(0, view.level - 1 / DRY_FRAMES);
      });
    },
    draw: (state) => {
      const { NET_HALF_WIDTH, WORLD_WIDTH } = constants;
      goo.forEach((view, side) => {
        view.g.visible = view.level > 0;
        if (!view.g.visible) return;
        const netX = state.net.x;
        const minX = side === 0 ? 0 : snap(netX + NET_HALF_WIDTH);
        const maxX = side === 0 ? snap(netX - NET_HALF_WIDTH) : WORLD_WIDTH;
        const floorY = floorYOf(state, side as Side);
        const key = `${minX}:${maxX}:${snap(floorY)}:${view.isWet}`;
        if (key !== view.drawnKey) {
          redraw(view.g, minX, maxX, floorY, view.isWet);
          view.drawnKey = key;
        }
        view.g.alpha = view.level;
      });
    },
    destroy: () => {
      for (const view of goo) view.g.destroy();
    },
  };
}
