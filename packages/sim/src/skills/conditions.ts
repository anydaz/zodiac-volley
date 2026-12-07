import type { Side, SimState } from '../types.ts';
import type { SkillCtx } from './skill-module.ts';

// Shared `canActivate` rules, so animals with the same rule behave (and show in the HUD) alike.

/** The ball is on `side`'s side of the net. */
export function isBallOnSide(state: SimState, side: Side): boolean {
  return side === 0 ? state.ball.x < state.net.x : state.ball.x > state.net.x;
}

/** The ball is on the caster's side of the net (Rat). */
export function ballOnOwnSide({ state, self }: SkillCtx): boolean {
  return isBallOnSide(state, self.side);
}
