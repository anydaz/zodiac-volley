import { physicsOf } from '../characters/stats.ts';
import { BALL_GRAVITY, BALL_RADIUS, WORLD_WIDTH } from '../constants.ts';
import { clamp, len } from '../math.ts';
import { feetRangeX, floorYAt, floorYOf } from '../systems/court.ts';
import type { PlayerState, SimState } from '../types.ts';
import { ballOnOwnSide } from './conditions.ts';
import type { EffectModule, OwnerMotion, SkillModule } from './skill-module.ts';

/** Longest look-ahead for the ball, in frames: far longer than any ball stays up. */
const FORECAST_FRAMES = 300;

/** A dash: move by (vx, vy) for `frames` frames. */
export type DashPlan = OwnerMotion & { readonly frames: number };

/**
 * Plans the Horse's dash: the first frame on which it can be where the ball will be, moving at
 * most `dashSpeed`. "Where the ball will be" puts the hitbox centre on the ball, inside the
 * Horse's own court (so the dash stops at the net) and above the floor. If the ball would land
 * first, the dash goes to the landing spot faster than usual: the ball is never out of reach.
 *
 * The forecast bounces off walls without losing speed and ignores the net and Storm Wind; over
 * a dash that moves the ball far less than the touch reach.
 */
export function planDash(state: SimState, p: PlayerState, dashSpeed: number): DashPlan {
  const { radius } = physicsOf(p.character);
  const range = feetRangeX(state, p);
  const floorY = floorYOf(state, p.side);
  let { x, y, vx, vy } = state.ball;
  for (let frames = 1; ; frames++) {
    vy += BALL_GRAVITY;
    x += vx;
    y += vy;
    if (x < BALL_RADIUS || x > WORLD_WIDTH - BALL_RADIUS) {
      x = clamp(x, BALL_RADIUS, WORLD_WIDTH - BALL_RADIUS);
      vx = -vx;
    }
    const lands = y + BALL_RADIUS >= floorYAt(state, x) || frames >= FORECAST_FRAMES;
    const feetX = clamp(x, range.min, range.max);
    // Hitbox centre on the ball, but the head stays on screen and the feet above the floor.
    const feetY = clamp(y + radius, radius * 2, floorY);
    const dx = feetX - p.x;
    const dy = feetY - p.y;
    if (lands || len(dx, dy) <= dashSpeed * frames) {
      return { vx: dx / frames, vy: dy / frames, frames };
    }
  }
}

/**
 * Horse: after the wind-up, a blazing straight-line dash (through the air if needed) to where
 * the ball will be, stopping at the net. Pressing hit during the dash or just after it spikes
 * on touch, even from the ground. Only usable with the ball on the Horse's side.
 */
export const blazingDashSkill: SkillModule<'blazingDash'> = {
  id: 'blazingDash',
  canActivate: ballOnOwnSide,
  fire({ state, self }, spec) {
    const plan = planDash(state, self, spec.dashSpeed);
    self.dive = null;
    state.effects = state.effects.filter(
      (e) => !(e.kind === 'blazingDash' && e.owner === self.side),
    );
    state.effects.push({
      kind: 'blazingDash',
      owner: self.side,
      framesLeft: plan.frames + spec.comboFrames,
      comboFrames: spec.comboFrames,
      vx: plan.vx,
      vy: plan.vy,
    });
  },
};

export const blazingDashEffect: EffectModule<'blazingDash'> = {
  kind: 'blazingDash',
  countdown: 'everyFrame',
  ownerMotion: (effect) =>
    effect.framesLeft > effect.comboFrames ? { vx: effect.vx, vy: effect.vy } : null,
  letsOwnerSpikeFromGround: true,
};
