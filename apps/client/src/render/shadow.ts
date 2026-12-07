import { constants } from '@zodiac/sim';
import { Sprite, type Texture } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';

const { GROUND_Y } = constants;

/** Shadows shrink as their owner rises, down to this fraction. */
const MIN_SHADOW_SCALE = 0.35;
/** Height (px) at which a shadow would vanish without the minimum. */
const SHADOW_FADE_HEIGHT_PX = 400;
/** Shadow frames (court art `shadow`) are this many art px wide, then 2 px wider each. */
const SMALLEST_SHADOW_ART_PX = 4;
/** The pixel-art shadows are drawn opaque; this lets the sand show through. */
const SHADOW_ALPHA = 0.3;
/** A shadow's middle sits this far below the floor (world px), so it stays on the sand. */
const SHADOW_BELOW_FLOOR_PX = 3 * SPRITE_SCALE;

export type Shadow = { readonly view: Sprite; readonly frames: readonly Texture[] };

/** A ground shadow from the court art's shadow sizes; `placeShadow` picks the size and moves it. */
export function createShadow(frames: readonly Texture[]): Shadow {
  const view = new Sprite(frames[0]);
  view.anchor.set(0.5);
  view.scale.set(SPRITE_SCALE);
  view.alpha = SHADOW_ALPHA;
  view.y = GROUND_Y + SHADOW_BELOW_FLOOR_PX;
  return { view, frames };
}

/** Index of the shadow frame closest to `widthArtPx`, clamped to the sizes drawn. */
export function shadowFrameIndex(widthArtPx: number, frameCount: number): number {
  const i = Math.round((widthArtPx - SMALLEST_SHADOW_ART_PX) / 2);
  return Math.min(frameCount - 1, Math.max(0, i));
}

/**
 * Puts a shadow on the floor under `x` (at `floorY`, raised on a Goat's Mountain), smaller the
 * higher its owner (`heightPx`) is. `sizePx` is the half-width on the ground, in world px. Sizes
 * and positions stay on the art grid.
 */
export function placeShadow(
  shadow: Shadow,
  x: number,
  heightPx: number,
  sizePx: number,
  floorY: number = GROUND_Y,
): void {
  const k = Math.max(MIN_SHADOW_SCALE, 1 - heightPx / SHADOW_FADE_HEIGHT_PX);
  // Half-width in world px is the full width in art px.
  const texture = shadow.frames[shadowFrameIndex(sizePx * k, shadow.frames.length)];
  if (texture && shadow.view.texture !== texture) shadow.view.texture = texture;
  // Even widths, centred: the middle sits on an art-pixel boundary.
  shadow.view.x = Math.round(x / SPRITE_SCALE) * SPRITE_SCALE;
  shadow.view.y = Math.round((floorY + SHADOW_BELOW_FLOOR_PX) / SPRITE_SCALE) * SPRITE_SCALE;
}
