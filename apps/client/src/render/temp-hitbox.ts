import type { CharacterId } from '../assets/manifest';

// TODO(P1.6): replace with the sim character table once packages/sim exists.
// Size stats and the radius formula are copied from prototype/zodiac-volley.html.
const SIZE_BY_CHARACTER: Record<CharacterId, number> = { ox: 5, snake: 3 };

/** Player hitbox radius in world px: 28 + 4 × size. */
export function hitboxRadiusPx(id: CharacterId): number {
  return 28 + 4 * SIZE_BY_CHARACTER[id];
}

/** Height of the hitbox centre above the feet; drops to half a radius while diving. */
export function hitboxCentreAboveFeetPx(id: CharacterId, isDiving: boolean): number {
  const radiusPx = hitboxRadiusPx(id);
  return isDiving ? radiusPx * 0.5 : radiusPx;
}
