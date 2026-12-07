import { physicsOf } from '../characters/stats.ts';
import { BALL_GRAVITY, BALL_RADIUS, WORLD_WIDTH } from '../constants.ts';
import { clamp, len } from '../math.ts';
import { feetRangeX, floorYAt, floorYOf, netTopYOf } from '../systems/court.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { isBallOnSide } from './conditions.ts';
import type { EffectModule, OwnerMotion, SkillModule } from './skill-module.ts';
import type { SpecOf } from './skill-spec.ts';

/** Longest look-ahead for the ball, in frames: far longer than any ball stays up. */
const FORECAST_FRAMES = 300;

/**
 * What the dash goes for: a spike point (high and near the net), the highest point it can
 * reach on its side, or the landing spot when it can't get there in time at its usual speed.
 */
export type DashTarget = 'spike' | 'peak' | 'landing';

/** A dash: move by (vx, vy) for `frames` frames. */
export type DashPlan = OwnerMotion & { readonly frames: number; readonly target: DashTarget };

type DashSpec = Pick<SpecOf<'blazingDash'>, 'dashSpeed' | 'spikeZonePx'>;

/**
 * Plans the Horse's dash, moving at most `dashSpeed`. It goes for the earliest frame the ball is
 * at spike height (the hitbox at or above the net top) within `spikeZonePx` of the net; failing that, for
 * the highest point of the ball it can reach on its side. "Where the ball is" puts the hitbox
 * centre on the ball, inside the Horse's own court (so the dash stops at the net) and above the
 * floor. If the ball would land first, the dash goes to the landing spot faster than usual: the
 * ball is never out of reach.
 *
 * The forecast bounces off walls without losing speed and ignores the net and Storm Wind; over
 * a dash that moves the ball far less than the touch reach.
 */
export function planDash(state: SimState, p: PlayerState, spec: DashSpec): DashPlan {
  const { radius } = physicsOf(p.character);
  const range = feetRangeX(state, p);
  const floorY = floorYOf(state, p.side);
  const netX = state.net.x;
  const netTopY = netTopYOf(state);
  let peak: DashPlan | null = null;
  let peakY = Infinity;
  let { x, y, vx, vy } = state.ball;
  for (let frames = 1; ; frames++) {
    vy += BALL_GRAVITY;
    x += vx;
    y += vy;
    if (x < BALL_RADIUS || x > WORLD_WIDTH - BALL_RADIUS) {
      x = clamp(x, BALL_RADIUS, WORLD_WIDTH - BALL_RADIUS);
      vx = -vx;
    }
    const feetX = clamp(x, range.min, range.max);
    // Hitbox centre on the ball, but the head stays on screen and the feet above the floor.
    const feetY = clamp(y + radius, radius * 2, floorY);
    const dx = feetX - p.x;
    const dy = feetY - p.y;
    const plan = (target: DashTarget): DashPlan => ({
      vx: dx / frames,
      vy: dy / frames,
      frames,
      target,
    });
    if (y + BALL_RADIUS >= floorYAt(state, x) || frames >= FORECAST_FRAMES) {
      return peak ?? plan('landing');
    }
    // The hitbox can sit on the ball: not past the net or above the top of the screen.
    const isTouchable = Math.abs(x - feetX) <= radius && y + radius >= radius * 2;
    if (!isTouchable || len(dx, dy) > spec.dashSpeed * frames) continue;
    // Spike height: the whole hitbox at or above the net top, so a spike can clear it.
    if (feetY <= netTopY && Math.abs(x - netX) <= spec.spikeZonePx) return plan('spike');
    if (y < peakY) {
      peakY = y;
      peak = plan('peak');
    }
  }
}

/**
 * Horse: arms a blazing straight-line dash. With the ball on the Horse's side the wind-up
 * starts at once; otherwise it starts on the first frame the ball comes over. The dash goes
 * for a spike point (stopping at the net) and spikes what it touches, aimed with the held
 * direction. A hit pressed any time from activation also spikes in the short combo window
 * after the dash, even from the ground.
 */
export const blazingDashSkill: SkillModule<'blazingDash'> = {
  id: 'blazingDash',
  arm({ state, self }) {
    state.effects = state.effects.filter(
      (e) => !((e.kind === 'blazingDash' || e.kind === 'dashArmed') && e.owner === self.side),
    );
    state.effects.push({ kind: 'dashArmed', owner: self.side, isHitBuffered: false });
    return !isBallOnSide(state, self.side);
  },
  fire({ state, self }, spec) {
    const plan = planDash(state, self, spec);
    const armed = state.effects.find((e) => e.kind === 'dashArmed' && e.owner === self.side);
    self.dive = null;
    state.effects = state.effects.filter(
      (e) => !((e.kind === 'blazingDash' || e.kind === 'dashArmed') && e.owner === self.side),
    );
    state.effects.push({
      kind: 'blazingDash',
      owner: self.side,
      framesLeft: plan.frames + spec.comboFrames,
      comboFrames: spec.comboFrames,
      vx: plan.vx,
      vy: plan.vy,
      isHitBuffered: armed?.kind === 'dashArmed' && armed.isHitBuffered,
    });
  },
};

// Ends with the rally: a dash armed for a ball that never came over is used up.
export const dashArmedEffect: EffectModule<'dashArmed'> = {
  kind: 'dashArmed',
  countdown: 'never',
  // Armed only while waiting for the ball; during the wind-up the Horse rears up instead.
  isArmed: (_effect, owner) => owner.castFrames === 0,
};

export const blazingDashEffect: EffectModule<'blazingDash'> = {
  kind: 'blazingDash',
  countdown: 'everyFrame',
  ownerMotion: (effect) =>
    effect.framesLeft > effect.comboFrames ? { vx: effect.vx, vy: effect.vy } : null,
  letsOwnerSpikeFromGround: true,
  // Touches are checked after `framesLeft` counted down for the frame, so `>=` is "the dash
  // moved the Horse this frame".
  ownerTouchSpikes: (effect) => effect.framesLeft >= effect.comboFrames || effect.isHitBuffered,
};

/** Remembers a hit pressed by `side` while their dash is armed, winding up or running. */
export function bufferDashHit(state: SimState, side: Side): void {
  for (const effect of state.effects) {
    if ((effect.kind === 'dashArmed' || effect.kind === 'blazingDash') && effect.owner === side) {
      effect.isHitBuffered = true;
    }
  }
}

/**
 * True if `side`'s armed dash should start its wind-up now: the ball is on their side in a live
 * rally, and they are free to move and not winding up already.
 */
export function isArmedDashDue(state: SimState, side: Side): boolean {
  const self = state.players[side];
  return (
    state.phase.kind === 'play' &&
    self.castFrames === 0 &&
    self.stoneFrames === 0 &&
    state.effects.some((e) => e.kind === 'dashArmed' && e.owner === side) &&
    isBallOnSide(state, side)
  );
}
