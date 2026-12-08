import { effectModuleOf } from '../skills/registry.ts';
import type { NetPull, OwnerMotion, SpikeBoost } from '../skills/skill-module.ts';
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

/** True if an effect `side` owns holds their skill cooldown (it waits for the effect to end). */
export function holdsCooldownOf(state: SimState, side: Side): boolean {
  return state.effects.some(
    (effect) => effect.owner === side && effectModuleOf(effect).holdsOwnerCooldown === true,
  );
}

/** Jump take-off multiplier for `side` from effects they own. */
export function jumpScaleOf(state: SimState, side: Side): number {
  let scale = 1;
  for (const effect of state.effects) {
    if (effect.owner === side) scale *= effectModuleOf(effect).ownerJumpScale?.(effect) ?? 1;
  }
  return scale;
}

/**
 * How effects `side` owns make a spike heavier, hit with the ball where it is now; no boost
 * is `{ 1, 0 }`.
 */
export function spikeBoostOf(state: SimState, side: Side): SpikeBoost {
  let speedScale = 1;
  let dropBoost = 0;
  for (const effect of state.effects) {
    if (effect.owner !== side) continue;
    const boost = effectModuleOf(effect).spikeBoost?.(effect, state.ball.y);
    if (!boost) continue;
    speedScale *= boost.speedScale;
    dropBoost += boost.dropBoost;
  }
  return { speedScale, dropBoost };
}

/** How an effect `side` owns moves them this frame (the latest cast wins), or `null`. */
export function ownerMotionOf(state: SimState, side: Side): OwnerMotion | null {
  let motion: OwnerMotion | null = null;
  for (const effect of state.effects) {
    if (effect.owner !== side) continue;
    motion = effectModuleOf(effect).ownerMotion?.(effect) ?? motion;
  }
  return motion;
}

/** How far effects `side` owns raise their floor, px; the highest wins. */
export function floorRiseOf(state: SimState, side: Side): number {
  let rise = 0;
  for (const effect of state.effects) {
    if (effect.owner !== side) continue;
    rise = Math.max(rise, effectModuleOf(effect).ownerFloorRise?.(effect) ?? 0);
  }
  return rise;
}

/** True if an effect `side` owns lets hit arm a spike from the ground. */
export function canSpikeFromGroundOf(state: SimState, side: Side): boolean {
  return state.effects.some(
    (effect) => effect.owner === side && effectModuleOf(effect).letsOwnerSpikeFromGround === true,
  );
}

/** True if an effect `side` owns makes their touches spikes this frame, without a hit press. */
export function touchSpikesOf(state: SimState, side: Side): boolean {
  return state.effects.some(
    (effect) => effect.owner === side && effectModuleOf(effect).ownerTouchSpikes?.(effect) === true,
  );
}

/** True if an effect `side` owns makes the ball pass through them this frame. */
export function touchesIgnoredOf(state: SimState, side: Side): boolean {
  return state.effects.some(
    (effect) =>
      effect.owner === side && effectModuleOf(effect).ignoresOwnerTouches?.(effect) === true,
  );
}

/** True if `side`'s skill is armed and waiting for its moment (Rat's trick, Horse's dash). */
export function isSkillArmed(state: SimState, side: Side): boolean {
  const owner = state.players[side];
  return state.effects.some(
    (effect) => effect.owner === side && effectModuleOf(effect).isArmed?.(effect, owner) === true,
  );
}

/** Ends the effects that don't outlast a rally (the court resets for the next one). */
export function endRallyEffects(state: SimState): void {
  state.effects = state.effects.filter((e) => effectModuleOf(e).keepsBetweenRallies === true);
}

/** Counts down effects with this timing and removes the ones that run out. */
export function countDownEffects(state: SimState, timing: 'everyFrame' | 'livePlay'): void {
  state.effects = state.effects.filter((effect) => {
    if (!('framesLeft' in effect) || effectModuleOf(effect).countdown !== timing) return true;
    effect.framesLeft -= 1;
    return effect.framesLeft > 0;
  });
}
