import type { Emit } from '../events.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { perchOf } from './roosters-perch.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type ClawKnockback = EffectOf<'clawKnockback'>;

/**
 * Tiger: arms the claw, on the ground or in the air, with the ball on either side. The Tiger's
 * next spike is a claw spike (faster, steeper); bumps leave it armed. The cooldown waits until
 * the claw spike is hit, or the rally ends.
 */
export const tigerClawSkill: SkillModule<'tigerClaw'> = {
  id: 'tigerClaw',
  fire({ state, self }, spec) {
    state.effects.push({
      kind: 'clawArmed',
      owner: self.side,
      spikeSpeedScale: spec.spikeSpeedScale,
      spikeDropBoost: spec.spikeDropBoost,
      knockbackPx: spec.knockbackPx,
      knockbackFrames: spec.knockbackFrames,
      immobilizeFrames: spec.immobilizeFrames,
    });
  },
};

// The arm and the claw ball end with the rally: an arm never spiked is used up.
export const clawArmedEffect: EffectModule<'clawArmed'> = {
  kind: 'clawArmed',
  countdown: 'never',
  holdsOwnerCooldown: true,
  isArmed: () => true,
  spikeBoost: (effect) => ({
    speedScale: effect.spikeSpeedScale,
    dropBoost: effect.spikeDropBoost,
  }),
};

export const clawBallEffect: EffectModule<'clawBall'> = { kind: 'clawBall', countdown: 'never' };

// Counted after both players moved, so a knockback of N frames locks for N frames: the shove,
// then the stun.
export const clawKnockbackEffect: EffectModule<'clawKnockback'> = {
  kind: 'clawKnockback',
  countdown: 'everyFrame',
};

/** The knockback `side` is under (from the opponent's claw), shove or stun, if any. */
export function knockbackOn(state: SimState, side: Side): ClawKnockback | undefined {
  return state.effects.find(
    (e): e is ClawKnockback => e.kind === 'clawKnockback' && e.owner !== side,
  );
}

/** The px `side` is shoved this frame by a claw knockback: 0 once it turns into the stun. */
export function knockbackShoveOf(state: SimState, side: Side): number {
  const knockback = knockbackOn(state, side);
  if (!knockback || knockback.framesLeft <= knockback.immobilizeFrames) return 0;
  return knockback.vx;
}

/** True while `side` is stunned after a claw knockback's shove (for the renderer). */
export function isClawStunned(state: SimState, side: Side): boolean {
  const knockback = knockbackOn(state, side);
  return knockback !== undefined && knockback.framesLeft <= knockback.immobilizeFrames;
}

/**
 * Called on every touch, before the ball's new velocity is set. A touch ends the claw ball; if
 * `p` is the Tiger's opponent, they are knocked back toward their baseline, then stunned, and lose
 * their spike and dive. A Rooster on its perch stays on the post and is only locked.
 */
export function strikeClawBall(state: SimState, p: PlayerState, emit: Emit): void {
  const claw = state.effects.find((e) => e.kind === 'clawBall');
  if (claw?.kind !== 'clawBall') return;
  state.effects = state.effects.filter((e) => e !== claw);
  if (p.side === claw.owner) return;

  const towardBaseline = p.side === 0 ? -1 : 1;
  const isShoved = perchOf(state, p.side) === undefined;
  state.effects = state.effects.filter((e) => !(e.kind === 'clawKnockback' && e.owner !== p.side));
  state.effects.push({
    kind: 'clawKnockback',
    owner: claw.owner,
    framesLeft: claw.knockbackFrames + claw.immobilizeFrames,
    vx: isShoved ? (towardBaseline * claw.knockbackPx) / claw.knockbackFrames : 0,
    immobilizeFrames: claw.immobilizeFrames,
  });
  p.spikeFrames = 0;
  p.dive = null;
  emit({ type: 'clawKnockback', side: p.side });
}

/**
 * Called after `side` spiked: if their claw is armed, that spike was the claw spike. The arm is
 * used up (the cooldown starts) and the ball becomes a claw ball.
 */
export function releaseClaw(state: SimState, side: Side, emit: Emit): void {
  const armed = state.effects.find((e) => e.kind === 'clawArmed' && e.owner === side);
  if (armed?.kind !== 'clawArmed') return;
  state.effects = state.effects.filter((e) => e !== armed);
  state.effects.push({
    kind: 'clawBall',
    owner: side,
    knockbackPx: armed.knockbackPx,
    knockbackFrames: armed.knockbackFrames,
    immobilizeFrames: armed.immobilizeFrames,
  });
  emit({ type: 'clawSpike', side });
}

/** True while `side`'s claw is armed. */
export function isClawArmed(state: SimState, side: Side): boolean {
  return state.effects.some((e) => e.kind === 'clawArmed' && e.owner === side);
}

/** True while the ball is a claw ball (for the renderer's trail). */
export function isClawBall(state: SimState): boolean {
  return state.effects.some((e) => e.kind === 'clawBall');
}
