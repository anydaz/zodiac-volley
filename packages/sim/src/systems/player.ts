import { physicsOf } from '../characters/stats.ts';
import { DIVE_FRAMES, PLAYER_GRAVITY, SPIKE_WINDOW_FRAMES } from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp } from '../math.ts';
import { fireSkill, startWindup, tryActivateSkill } from '../skills/activation.ts';
import { bufferDashHit, isArmedDashDue } from '../skills/blazing-dash.ts';
import { updatePercher } from '../skills/roosters-perch.ts';
import { hairCloneTowerOf, TOWER_SPEED_SCALE, updateHairCloneTower } from '../skills/hair-clone.ts';
import { knockbackOn, knockbackShoveOf } from '../skills/tiger-claw.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { feetRangeX, floorYOf } from './court.ts';
import { canSpikeFromGroundOf, jumpScaleOf, ownerMotionOf } from './effects.ts';
import { NO_INTENT, type Intent } from './intent.ts';

// Dive speed curve: fast at the start, easing out. Higher = longer dives.
const DIVE_SPEED_SCALE = 1.5;
const DIVE_SPEED_FLOOR = 0.15;

/**
 * One frame for one player: timers, skill, then a Rooster's perch, a skill's forced move (a
 * dash) or their own run / dive / jump / spike and gravity, a Tiger's knockback, then court
 * bounds. A Monkey's tower walks slower and jumps as one, its clones riding on its head.
 */
export function updatePlayer(state: SimState, side: Side, intent: Intent, emit: Emit): void {
  const p = state.players[side];
  let act = intent;

  if (p.hitCooldownFrames > 0) p.hitCooldownFrames -= 1;
  if (p.stoneFrames > 0) {
    p.stoneFrames -= 1;
    act = NO_INTENT;
  }
  if (p.castFrames > 0) {
    p.castFrames -= 1;
    if (p.castFrames === 0) fireSkill(state, side, emit);
    act = NO_INTENT;
  }
  // Knocked back by a Tiger's claw: no control until the shove and the stun after it end.
  const knockback = knockbackOn(state, side);
  if (knockback) act = NO_INTENT;
  if (act.skillPressed) tryActivateSkill(state, side, emit);
  // A Horse's armed dash: hit presses are never too early, and the wind-up starts once the
  // ball comes over.
  if (intent.hitPressed && p.stoneFrames === 0 && !knockback) bufferDashHit(state, side);
  if (isArmedDashDue(state, side)) {
    startWindup(state, side, emit);
    act = NO_INTENT;
  }

  // A Rooster on its perch moves by the perch's rules, not its legs.
  if (updatePercher(state, side, act, emit)) return;

  const shoveVx = knockbackShoveOf(state, side);
  if (hairCloneTowerOf(state, side)) {
    // The Monkey is the tower's base: it walks (slower) and jumps with the clones on its head;
    // the top clone spikes.
    const walkVx = act.x * physicsOf(p.character).runSpeed * TOWER_SPEED_SCALE;
    moveBody(state, p, { ...NO_INTENT, up: act.up }, shoveVx + walkVx, emit);
    updateHairCloneTower(state, side, act, emit);
  } else {
    moveBody(state, p, act, shoveVx, emit);
  }
}

/**
 * Moves `p` on their legs (run / dive / jump / spike and gravity) or by a skill's forced move
 * (a dash), shoved sideways by `shoveVx` (a Tiger's knockback, a Monkey tower's walk), then
 * keeps them in their court.
 */
function moveBody(state: SimState, p: PlayerState, act: Intent, shoveVx: number, emit: Emit): void {
  const side = p.side;
  const physics = physicsOf(p.character);
  // A statue doesn't dash; the dash's frames still run out.
  const motion = p.stoneFrames > 0 ? null : ownerMotionOf(state, side);
  const canSpikeFromGround = canSpikeFromGroundOf(state, side);
  const floorY = floorYOf(state, side);
  // The floor may rise or sink under a Goat's Mountain: standing players ride it.
  if (!p.isAirborne) p.y = floorY;

  if (motion !== null) {
    p.dive = null;
    p.x += motion.vx;
    p.y = Math.min(p.y + motion.vy, floorY);
    // Falls from rest when the dash ends in the air.
    p.vy = 0;
    p.isAirborne = p.y < floorY;
    if (act.hitPressed && p.spikeFrames === 0) p.spikeFrames = SPIKE_WINDOW_FRAMES;
  } else if (p.dive !== null) {
    p.dive.framesLeft -= 1;
    const ease = p.dive.framesLeft / DIVE_FRAMES + DIVE_SPEED_FLOOR;
    p.x += p.dive.dir * physics.runSpeed * DIVE_SPEED_SCALE * ease;
    if (p.dive.framesLeft === 0) p.dive = null;
  } else {
    p.x += act.x * physics.runSpeed;
    if (!p.isAirborne) {
      if (act.up) {
        p.vy = physics.jumpVelocity * jumpScaleOf(state, side);
        p.isAirborne = true;
        // The winner's celebration hops after the match are silent.
        if (state.phase.kind !== 'over') emit({ type: 'jump', side });
      } else if (act.hitPressed && canSpikeFromGround) {
        // Dash combo: hit arms a spike from the ground.
        if (p.spikeFrames === 0) p.spikeFrames = SPIKE_WINDOW_FRAMES;
      } else if (act.hitPressed && act.x !== 0 && state.phase.kind === 'play') {
        p.dive = { framesLeft: DIVE_FRAMES, dir: act.x };
        emit({ type: 'dive', side });
      }
    } else if (act.hitPressed && p.spikeFrames === 0) {
      p.spikeFrames = SPIKE_WINDOW_FRAMES;
    }
  }

  p.x += shoveVx;

  if (p.isAirborne && motion === null) {
    p.vy += PLAYER_GRAVITY;
    p.y += p.vy;
    // A rising floor that passes the feet of a player in the air lands them on it.
    if (p.y >= floorY) {
      p.y = floorY;
      p.vy = 0;
      p.isAirborne = false;
      // Landing ends a spike, unless a dash combo keeps it armed.
      if (!canSpikeFromGround) p.spikeFrames = 0;
    }
  }
  // An armed spike waits for the dash to reach the ball.
  if (p.spikeFrames > 0 && motion === null) p.spikeFrames -= 1;

  const range = feetRangeX(state, p);
  p.x = clamp(p.x, range.min, range.max);
}
