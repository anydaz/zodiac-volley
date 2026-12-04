import { effectModuleOf } from '../skills/registry.ts';
import type { NetPull } from '../skills/skill-module.ts';
import type { Side, SimState } from '../types.ts';

/** Where skills hold the net this frame; the latest cast wins. `null` = back to the centre. */
export function netPullOf(state: SimState): NetPull | null {
  let pull: NetPull | null = null;
  for (const effect of state.effects) {
    const module = effectModuleOf(effect);
    if (module.netPull) pull = module.netPull(effect);
  }
  return pull;
}

/**
 * Sideways acceleration on the ball from effects, px per frame², or `null` when no effect
 * pushes the ball (then the ball's speed isn't capped either).
 */
export function ballAccelXOf(state: SimState): number | null {
  let accel: number | null = null;
  for (const effect of state.effects) {
    const push = effectModuleOf(effect).ballAccelX?.(effect);
    if (push !== undefined) accel = (accel ?? 0) + push;
  }
  return accel;
}

/** Gravity multiplier for `side` from effects they own. */
export function gravityScaleOf(state: SimState, side: Side): number {
  let scale = 1;
  for (const effect of state.effects) {
    if (effect.owner === side) scale *= effectModuleOf(effect).ownerGravityScale?.(effect) ?? 1;
  }
  return scale;
}

/** Counts down effects with this timing and removes the ones that run out. */
export function countDownEffects(state: SimState, timing: 'everyFrame' | 'livePlay'): void {
  state.effects = state.effects.filter((effect) => {
    if (!('framesLeft' in effect) || effectModuleOf(effect).countdown !== timing) return true;
    effect.framesLeft -= 1;
    return effect.framesLeft > 0;
  });
}

/** Removes effects that end when `side` lands. */
export function endEffectsOnLanding(state: SimState, side: Side): void {
  state.effects = state.effects.filter(
    (effect) => effect.owner !== side || !effectModuleOf(effect).endsWhenOwnerLands,
  );
}
