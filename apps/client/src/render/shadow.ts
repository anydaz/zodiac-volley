import { constants } from '@zodiac/sim';
import { Graphics } from 'pixi.js';

const { GROUND_Y } = constants;

/** Shadows shrink as their owner rises, down to this fraction. */
const MIN_SHADOW_SCALE = 0.35;
/** Height (px) at which a shadow would vanish without the minimum. */
const SHADOW_FADE_HEIGHT_PX = 400;

/** A unit ground shadow; `placeShadow` sizes and moves it. */
export function createShadow(): Graphics {
  return new Graphics().ellipse(0, 0, 1, 0.28).fill({ color: '#5a3c14', alpha: 0.3 });
}

/** Puts a shadow on the sand under `x`, smaller the higher its owner (`heightPx`) is. */
export function placeShadow(shadow: Graphics, x: number, heightPx: number, sizePx: number): void {
  const k = Math.max(MIN_SHADOW_SCALE, 1 - heightPx / SHADOW_FADE_HEIGHT_PX);
  shadow.position.set(x, GROUND_Y + 3);
  shadow.scale.set(sizePx * k);
}
