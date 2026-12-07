import { physicsOf } from '../characters/stats.ts';
import { NET_HALF_WIDTH, PLAYER_EDGE_MARGIN, WORLD_WIDTH } from '../constants.ts';
import type { PlayerState, SimState } from '../types.ts';

/** Where a player's feet may be on x: inside their own court, clear of the wall and net. */
export function feetRangeX(state: SimState, p: PlayerState): { min: number; max: number } {
  const margin = physicsOf(p.character).radius * PLAYER_EDGE_MARGIN;
  const netX = state.net.x;
  return p.side === 0
    ? { min: margin, max: netX - NET_HALF_WIDTH - margin }
    : { min: netX + NET_HALF_WIDTH + margin, max: WORLD_WIDTH - margin };
}
