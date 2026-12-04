import { physicsOf } from '../characters/stats.ts';
import {
  DIVE_FRAMES,
  GROUND_Y,
  NET_HALF_WIDTH,
  PLAYER_EDGE_MARGIN,
  PLAYER_GRAVITY,
  SPIKE_WINDOW_FRAMES,
  WORLD_WIDTH,
} from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp } from '../math.ts';
import { fireSkill, tryActivateSkill } from '../skills/activation.ts';
import type { Side, SimState } from '../types.ts';
import { endEffectsOnLanding, gravityScaleOf } from './effects.ts';
import { NO_INTENT, type Intent } from './intent.ts';

// Dive speed curve: fast at the start, easing out. Higher = longer dives.
const DIVE_SPEED_SCALE = 1.5;
const DIVE_SPEED_FLOOR = 0.15;

/** One frame for one player: timers, skill, run / dive / jump / spike, gravity, court bounds. */
export function updatePlayer(state: SimState, side: Side, intent: Intent, emit: Emit): void {
  const p = state.players[side];
  const physics = physicsOf(p.character);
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
  if (act.skillPressed) tryActivateSkill(state, side, emit);

  if (p.dive !== null) {
    p.dive.framesLeft -= 1;
    const ease = p.dive.framesLeft / DIVE_FRAMES + DIVE_SPEED_FLOOR;
    p.x += p.dive.dir * physics.runSpeed * DIVE_SPEED_SCALE * ease;
    if (p.dive.framesLeft === 0) p.dive = null;
  } else {
    p.x += act.x * physics.runSpeed;
    if (!p.isAirborne) {
      if (act.up) {
        p.vy = physics.jumpVelocity;
        p.isAirborne = true;
        // The winner's celebration hops after the match are silent.
        if (state.phase.kind !== 'over') emit({ type: 'jump', side });
      } else if (act.hitPressed && act.x !== 0 && state.phase.kind === 'play') {
        p.dive = { framesLeft: DIVE_FRAMES, dir: act.x };
        emit({ type: 'dive', side });
      }
    } else if (act.hitPressed && p.spikeFrames === 0) {
      p.spikeFrames = SPIKE_WINDOW_FRAMES;
    }
  }

  if (p.isAirborne) {
    p.vy += PLAYER_GRAVITY * gravityScaleOf(state, side);
    p.y += p.vy;
    if (p.y >= GROUND_Y) {
      p.y = GROUND_Y;
      p.vy = 0;
      p.isAirborne = false;
      p.spikeFrames = 0;
      endEffectsOnLanding(state, side);
    }
  }
  if (p.spikeFrames > 0) p.spikeFrames -= 1;

  const margin = physics.radius * PLAYER_EDGE_MARGIN;
  const netX = state.net.x;
  const min = side === 0 ? margin : netX + NET_HALF_WIDTH + margin;
  const max = side === 0 ? netX - NET_HALF_WIDTH - margin : WORLD_WIDTH - margin;
  p.x = clamp(p.x, min, max);
}
