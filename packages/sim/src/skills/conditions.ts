import type { SkillCtx } from './skill-module.ts';

// Shared `canActivate` rules, so animals with the same rule behave (and show in the HUD) alike.

/** The ball is on the caster's side of the net (Horse, Rat). */
export function ballOnOwnSide({ state, self }: SkillCtx): boolean {
  return self.side === 0 ? state.ball.x < state.net.x : state.ball.x > state.net.x;
}
