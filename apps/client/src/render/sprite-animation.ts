import type { PlayerState, SimState } from '@zodiac/sim';

import type { AnimationName } from '../assets/animations';
import { facingOf, isRunning } from './player-motion';

/** Which sprite animation shows a player's current state (P2.10). */
export function animationFor(p: PlayerState, state: SimState): AnimationName {
  const phase = state.phase;
  if (phase.kind === 'over') return phase.winner === p.side ? 'win' : 'lose';
  if (p.castFrames > 0) return 'skill';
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
