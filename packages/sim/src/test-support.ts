// Helpers for sim tests only (not exported from the package).
import { createMatch } from './match.ts';
import type { CharacterId } from './characters/roster.ts';
import type { SimState } from './types.ts';

/** A fresh match already in live play, so skills and the ball rules apply. */
export function liveMatch(left: CharacterId, right: CharacterId, seed = 1): SimState {
  const state = createMatch({ seed, characters: [left, right], winScore: 15 });
  state.phase = { kind: 'play' };
  return state;
}
