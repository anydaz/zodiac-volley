import {
  hairCloneTowerOf,
  knockbackOn,
  ownerMotionOf,
  perchOf,
  type PlayerState,
  type SimState,
} from '@zodiac/sim';

import type { AnimationName } from '../assets/animations';
import { facingOf, isRunning } from './player-motion';

/** Which sprite animation shows a player's current state (P2.10). */
export function animationFor(p: PlayerState, state: SimState): AnimationName {
  const phase = state.phase;
  if (phase.kind === 'over') return phase.winner === p.side ? 'win' : 'lose';
  // Knocked back and then stunned by a Tiger's claw: staggering, whatever else it was doing.
  if (knockbackOn(state, p.side)) return 'lose';
  if (p.castFrames > 0) return 'skill';
  // Hair Clone tower: the Monkey and the middle clones brace under the one above; the top clone
  // plays as usual.
  const tower = hairCloneTowerOf(state, p.side);
  if (tower && tower.clones.at(-1) !== p) return 'brace';
  // Rooster's Perch: the flap up is the skill animation; standing on the post, the perched idle.
  const perch = perchOf(state, p.side);
  if (perch?.stage === 'flap') return 'skill';
  if (perch?.stage === 'perched' && !p.isAirborne) return 'perch';
  // Blazing Dash: a lunge pose, toward the net or away; the spike pose once hit is pressed.
  const dash = p.stoneFrames > 0 ? null : ownerMotionOf(state, p.side);
  if (dash) {
    if (p.spikeFrames > 0) return 'spike';
    return dash.vx * facingOf(p.side) >= 0 ? 'dive-forward' : 'dive-back';
  }
  // Diving toward the net (the way the art faces) is a forward dive; away from it, a back dive.
  if (p.dive) return p.dive.dir === facingOf(p.side) ? 'dive-forward' : 'dive-back';
  if (p.isAirborne) return p.spikeFrames > 0 ? 'spike' : 'jump';
  if (isRunning(p, state)) return 'run';
  return 'idle';
}

/**
 * Frame to show `elapsedMs` into an animation with these frame durations. Looping animations
 * wrap; one-shots hold their last frame. Time comes from sim frames, so pausing freezes the
 * art and replays draw the same frames.
 */
export function frameIndexAt(
  durationsMs: readonly number[],
  elapsedMs: number,
  isLooping: boolean,
): number {
  const total = durationsMs.reduce((sum, d) => sum + d, 0);
  if (durationsMs.length === 0 || total <= 0) return 0;
  if (!isLooping && elapsedMs >= total) return durationsMs.length - 1;
  let t = isLooping ? elapsedMs % total : elapsedMs;
  for (let i = 0; i < durationsMs.length; i++) {
    t -= durationsMs[i] ?? 0;
    if (t < 0) return i;
  }
  return durationsMs.length - 1;
}

/** Below this vertical speed (px per frame) a jump shows its apex frame (~8 frames). */
const APEX_SPEED = 3;

/**
 * Jump frames show rise, apex and fall (art.md): picked from vertical speed, not time, so the
 * art matches the arc whatever its height (Moon Leap jumps go higher).
 */
export function jumpFrameIndex(vy: number, frameCount: number): number {
  const last = frameCount - 1;
  if (vy < -APEX_SPEED) return 0;
  if (vy > APEX_SPEED) return last;
  return Math.min(1, last);
}

/** Which of `count` evenly spun frames shows a ball turned `rotation` radians (clockwise). */
export function spinFrameIndex(rotation: number, count: number): number {
  const turns = rotation / (Math.PI * 2);
  const index = Math.round(turns * count) % count;
  return index < 0 ? index + count : index;
}
