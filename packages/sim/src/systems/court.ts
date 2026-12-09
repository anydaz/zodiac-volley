import { physicsOf } from '../characters/stats.ts';
import {
  GROUND_Y,
  NET_HALF_WIDTH,
  NET_TOP_Y,
  PLAYER_EDGE_MARGIN,
  WORLD_WIDTH,
} from '../constants.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { floorRiseOf, netRiseOf } from './effects.ts';

/** Where a player's feet may be on x: inside their own court, clear of the wall and net. */
export function feetRangeX(state: SimState, p: PlayerState): { min: number; max: number } {
  const margin = physicsOf(p.character).radius * PLAYER_EDGE_MARGIN;
  const netX = state.net.x;
  return p.side === 0
    ? { min: margin, max: netX - NET_HALF_WIDTH - margin }
    : { min: netX + NET_HALF_WIDTH + margin, max: WORLD_WIDTH - margin };
}

/** The side of the net `x` is on. */
export const sideAt = (state: SimState, x: number): Side => (x < state.net.x ? 0 : 1);

/** y of `side`'s floor: `GROUND_Y` unless a Goat's Mountain raises it. */
export const floorYOf = (state: SimState, side: Side): number =>
  GROUND_Y - floorRiseOf(state, side);

/** y of the floor under `x`. */
export const floorYAt = (state: SimState, x: number): number => floorYOf(state, sideAt(state, x));

/** y of the net post's top: it rises with the higher floor, so the net stays as tall on that side. */
export const netPostTopYOf = (state: SimState): number =>
  NET_TOP_Y - Math.max(floorRiseOf(state, 0), floorRiseOf(state, 1));

/**
 * y of the top of the net the ball and players meet: the post, plus a perched Rooster's nest,
 * which counts as part of the net while it's up.
 */
export const netTopYOf = (state: SimState): number => netPostTopYOf(state) - netRiseOf(state);
