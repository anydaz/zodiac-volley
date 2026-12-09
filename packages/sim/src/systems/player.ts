import { physicsOf } from '../characters/stats.ts';
import { DIVE_FRAMES, PLAYER_GRAVITY, SPIKE_WINDOW_FRAMES } from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp } from '../math.ts';
import { fireSkill, tryActivateSkill } from '../skills/activation.ts';
import { updatePercher } from '../skills/roosters-perch.ts';
import { fetchCarryOf, keepCarrierBack } from '../skills/fetch.ts';
import { hairCloneTowerOf, TOWER_SPEED_SCALE, updateHairCloneTower } from '../skills/hair-clone.ts';
import { mudOn, stepIntoMud, updateMudBath } from '../skills/mud-bath.ts';
import { blockByFence, updateShowFence } from '../skills/show-jump.ts';
import { panicOn, runScaleOf, updateRoarWave } from '../skills/terrifying-roar.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { feetRangeX, floorYOf } from './court.ts';
import { jumpScaleOf } from './effects.ts';
import { NO_INTENT, type Intent } from './intent.ts';

// Dive speed curve: fast at the start, easing out. Higher = longer dives.
const DIVE_SPEED_SCALE = 1.5;
const DIVE_SPEED_FLOOR = 0.15;

/**
 * One frame for one player: timers, skill (and a Horse's fence, a Tiger's shockwave), then a
 * Rooster's perch or their own run / dive / jump / spike and gravity, court bounds and a fence in
 * the way. A Monkey's tower walks slower and jumps as one, its clones riding on its head. A
 * Tiger's roar panics them: left and right swap and they run slower. A Pig's mud slows them,
 * turns the jump into a little hop with no spike (a tower can't jump at all) and the dive into a
 * short belly-slide. A Dog carrying the ball can't dive and keeps back from the net.
 */
export function updatePlayer(state: SimState, side: Side, intent: Intent, emit: Emit): void {
  const p = state.players[side];
  let act = intent;
  // Before the wind-up below can fire new mud, so fresh mud lasts its full time.
  updateMudBath(state, side);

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
  // Panicked by a Tiger's roar: left is right and right is left.
  if (panicOn(state, side)) act = { ...act, x: act.x === 0 ? 0 : act.x === 1 ? -1 : 1 };
  if (act.skillPressed) tryActivateSkill(state, side, emit);
  // A Dog with the ball in its mouth can't dive; its hit is the spit (see `carryFetchedBall`).
  if (fetchCarryOf(state, side)) act = { ...act, hitPressed: false };
  updateShowFence(state, side, emit);
  updateRoarWave(state, side, emit);

  // A Rooster on its perch moves by the perch's rules, not its legs.
  if (updatePercher(state, side, act, emit)) return;

  if (hairCloneTowerOf(state, side)) {
    // The Monkey is the tower's base: it walks (slower) and jumps with the clones on its head;
    // the top clone spikes.
    const walkVx = act.x * physicsOf(p.character).runSpeed * TOWER_SPEED_SCALE;
    const canJump = mudOn(state, side) === undefined;
    moveBody(
      state,
      p,
      { ...NO_INTENT, up: act.up && canJump },
      walkVx * legScaleOf(state, side),
      emit,
    );
    updateHairCloneTower(state, side, act, emit);
  } else {
    moveBody(state, p, act, 0, emit);
  }
}

/** `side`'s run speed multiplier: slower while panicked or in mud. */
function legScaleOf(state: SimState, side: Side): number {
  return runScaleOf(state, side) * (mudOn(state, side)?.runScale ?? 1);
}

/**
 * Moves `p` on their legs (run / dive / jump / spike and gravity), shoved sideways by `shoveVx`
 * (a Monkey tower's walk), then keeps them in their court and out of a
 * Horse's fence.
 */
function moveBody(state: SimState, p: PlayerState, act: Intent, shoveVx: number, emit: Emit): void {
  const side = p.side;
  const physics = physicsOf(p.character);
  const prevX = p.x;
  const prevY = p.y;
  const floorY = floorYOf(state, side);
  // The floor may rise or sink under a Goat's Mountain: standing players ride it.
  if (!p.isAirborne) p.y = floorY;
  // Mud only sticks once they stand in it: a player in the air when it lands comes down into it.
  stepIntoMud(state, p);
  const mud = mudOn(state, side);

  if (p.dive !== null) {
    p.dive.framesLeft -= 1;
    const ease = p.dive.framesLeft / DIVE_FRAMES + DIVE_SPEED_FLOOR;
    p.x += p.dive.dir * physics.runSpeed * DIVE_SPEED_SCALE * ease * (mud?.slideScale ?? 1);
    if (p.dive.framesLeft === 0) p.dive = null;
  } else {
    p.x += act.x * physics.runSpeed * legScaleOf(state, side);
    if (!p.isAirborne) {
      if (act.up) {
        p.vy = physics.jumpVelocity * jumpScaleOf(state, side) * (mud?.hopVelocityScale ?? 1);
        p.isAirborne = true;
        // The winner's celebration hops after the match are silent.
        if (mud) emit({ type: 'mudHop', side });
        else if (state.phase.kind !== 'over') emit({ type: 'jump', side });
      } else if (act.hitPressed && act.x !== 0 && state.phase.kind === 'play') {
        p.dive = { framesLeft: DIVE_FRAMES, dir: act.x };
        emit({ type: 'dive', side });
      }
    } else if (act.hitPressed && p.spikeFrames === 0 && !mud) {
      // In mud the hop is too low to spike: a touch in it is a bump.
      p.spikeFrames = SPIKE_WINDOW_FRAMES;
    }
  }

  p.x += shoveVx;

  if (p.isAirborne) {
    p.vy += PLAYER_GRAVITY;
    p.y += p.vy;
    // A rising floor that passes the feet of a player in the air lands them on it.
    if (p.y >= floorY) {
      p.y = floorY;
      p.vy = 0;
      p.isAirborne = false;
      p.spikeFrames = 0;
    }
  }
  if (p.spikeFrames > 0) p.spikeFrames -= 1;

  const range = feetRangeX(state, p);
  p.x = clamp(p.x, range.min, range.max);
  keepCarrierBack(state, p, prevX);
  blockByFence(state, p, prevX, prevY, emit);
}
