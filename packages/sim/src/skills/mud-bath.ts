import { secToFrames } from '../time.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type MudBath = EffectOf<'mudBath'>;

/**
 * Pig: belly-flops, and mud splashes over the opponent's whole half for `durationSec` of live
 * play. Standing in it they run slower, the jump is a tiny squelch hop that can't spike, and a
 * dive is a short belly-slide. The ball isn't touched. Any time in live play, ground or air,
 * ball on either side. The cooldown starts once the mud dries.
 */
export const mudBathSkill: SkillModule<'mudBath'> = {
  id: 'mudBath',
  fire({ state, self }, spec) {
    state.effects.push({
      kind: 'mudBath',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      hasLandedIn: false,
      runScale: spec.runScale,
      // Jump height grows with the square of the take-off speed.
      hopVelocityScale: Math.sqrt(spec.hopHeightShare),
      slideScale: spec.slideScale,
    });
  },
};

// Counted down and ended with the rally by `updateMudBath`.
export const mudBathEffect: EffectModule<'mudBath'> = {
  kind: 'mudBath',
  countdown: 'never',
  holdsOwnerCooldown: true,
};

/** The mud on `side`'s half (from the opponent's Pig), if any, muddy or not yet. */
export function mudBathOn(state: SimState, side: Side): MudBath | undefined {
  return state.effects.find((e): e is MudBath => e.kind === 'mudBath' && e.owner !== side);
}

/**
 * The mud `side` is stuck in, if any: only once they've stood in it, and never a Rabbit with
 * its Moon Leap up (it bounds over the mud).
 */
export function mudOn(state: SimState, side: Side): MudBath | undefined {
  const mud = mudBathOn(state, side);
  if (!mud?.hasLandedIn) return undefined;
  const hasMoonLeap = state.effects.some((e) => e.kind === 'moonLeap' && e.owner === side);
  return hasMoonLeap ? undefined : mud;
}

/** Marks the mud on `p`'s half as landed in once they stand on their floor. */
export function stepIntoMud(state: SimState, p: PlayerState): void {
  const mud = mudBathOn(state, p.side);
  if (mud && !p.isAirborne) mud.hasLandedIn = true;
}

/**
 * Called once per frame for the Pig's side, before its skill can fire: counts its mud down in
 * live play and dries it when its time is up, or at once when the rally is over.
 */
export function updateMudBath(state: SimState, side: Side): void {
  const mud = state.effects.find((e) => e.kind === 'mudBath' && e.owner === side);
  if (mud?.kind !== 'mudBath') return;
  const isLive = state.phase.kind === 'play';
  if (isLive) mud.framesLeft -= 1;
  if (!isLive || mud.framesLeft <= 0) state.effects = state.effects.filter((e) => e !== mud);
}
