import { physicsOf } from '../characters/stats.ts';
import { BALL_GRAVITY, BALL_RADIUS, HIT_COOLDOWN_FRAMES, POINT_FRAMES } from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp, len } from '../math.ts';
import { nextRange } from '../rng.ts';
import { monkeyDoubleOf } from '../skills/hair-clone.ts';
import { flyDecoys, resolveDecoys, splitArmedDecoys } from '../skills/decoy-split.ts';
import type { SpikeBoost } from '../skills/skill-module.ts';
import { releaseClaw, strikeClawBall } from '../skills/tiger-claw.ts';
import type { PerSide, PlayerState, SimState } from '../types.ts';
import {
  bounceOffFloor,
  bounceOffWalls,
  canTouch,
  flyLiveBall,
  hasLanded,
  hitboxCentreY,
} from './ball-physics.ts';
import { sideAt } from './court.ts';
import { spikeBoostOf, touchSpikesOf } from './effects.ts';
import type { Intent } from './intent.ts';

const GROUND_FRICTION_LIVE = 0.6;
const GROUND_FRICTION_DEAD = 0.7;

// Touch tuning. Higher numbers = faster ball.
const BUMP_SPEED_PER_OFFSET = 16;
const BUMP_MAX_SPEED = 10;
const BUMP_JITTER = 0.6;
const BUMP_UP_SPEED = -13;
const DIVE_BUMP_UP_SPEED = -11;
const STONE_DEFLECT_SPEED = 10;
const STONE_DEFLECT_MAX = 6;
const STONE_DEFLECT_UP_SPEED = -8;

const NO_SPIKE_BOOST: SpikeBoost = { speedScale: 1, dropBoost: 0 };

/** Direction a player hits toward: 1 for the left player, -1 for the right one. */
export const towardNetOf = (p: PlayerState): -1 | 1 => (p.side === 0 ? 1 : -1);

/** Ball velocity from a spike, aimed with the held direction; `boost` makes it heavier. */
export function spikeVelocity(
  p: PlayerState,
  aim: Pick<Intent, 'x' | 'up' | 'down'>,
  boost: SpikeBoost = NO_SPIKE_BOOST,
): { vx: number; vy: number } {
  const dir = towardNetOf(p);
  const power = physicsOf(p.character).power;
  let vx = dir * 13;
  let vy = 3;
  if (aim.down) {
    vx = dir * 11;
    vy = 11;
  }
  if (aim.up) {
    vx = dir * 8;
    vy = -11;
  }
  if (aim.x === dir) vx = dir * 17;
  else if (aim.x === -dir) vx = dir * 6;
  const scale = power * boost.speedScale;
  return { vx: vx * scale, vy: vy * scale + boost.dropBoost };
}

function touchBall(state: SimState, p: PlayerState, intent: Intent, emit: Emit): void {
  const ball = state.ball;
  const { radius, power } = physicsOf(p.character);
  const cy = hitboxCentreY(p);
  const dx = ball.x - p.x;
  const dy = ball.y - cy;
  const d = len(dx, dy) || 1;
  // Push the ball just outside the hitbox so it can't be touched twice.
  ball.x = p.x + (dx / d) * (BALL_RADIUS + radius + 1);
  ball.y = cy + (dy / d) * (BALL_RADIUS + radius + 1);
  strikeClawBall(state, p, emit);

  if (p.stoneFrames > 0) {
    // A statue only deflects.
    ball.vx = clamp((dx / radius) * STONE_DEFLECT_SPEED, -STONE_DEFLECT_MAX, STONE_DEFLECT_MAX);
    ball.vy = STONE_DEFLECT_UP_SPEED;
    ball.isPowered = false;
    emit({ type: 'deflect', side: p.side });
  } else if (p.spikeFrames > 0 || touchSpikesOf(state, p.side)) {
    // Armed in the air, or by a Horse's dash (its combo works from the ground too).
    const v = spikeVelocity(p, intent, spikeBoostOf(state, p.side));
    ball.vx = v.vx;
    ball.vy = v.vy;
    ball.isPowered = true;
    emit({ type: 'spike', side: p.side });
    releaseClaw(state, p.side, emit);
  } else {
    const max = BUMP_MAX_SPEED * power;
    const jitter = nextRange(state, -BUMP_JITTER, BUMP_JITTER);
    ball.vx = clamp((dx / radius) * BUMP_SPEED_PER_OFFSET * power + jitter, -max, max);
    ball.vy = p.dive !== null ? DIVE_BUMP_UP_SPEED : BUMP_UP_SPEED;
    ball.isPowered = false;
    emit({ type: 'bump', side: p.side });
  }
  p.hitCooldownFrames = HIT_COOLDOWN_FRAMES;
}

/**
 * One frame of a live rally: the ball (and any Rat fake) flies, an armed Rat ball splits as it
 * crosses the net, players touch it, and it may score on the sand. Fakes never score.
 */
export function updateLiveBall(state: SimState, intents: PerSide<Intent>, emit: Emit): void {
  const ball = state.ball;
  const prevX = ball.x;
  flyLiveBall(state, ball, emit);
  flyDecoys(state, emit);
  splitArmedDecoys(state, prevX, emit);

  let isTouched = false;
  for (const p of state.players) {
    // A Monkey's double touches for the Monkey; on a tie the Monkey takes it. One touch makes
    // both wait, so they never hit the same ball twice in a row.
    const double = monkeyDoubleOf(state, p.side)?.body;
    const bodies = double ? [p, double] : [p];
    const toucher = bodies.find((body) => canTouch(state, body, ball));
    if (!toucher) continue;
    touchBall(state, toucher, intents[p.side], emit);
    for (const body of bodies) body.hitCooldownFrames = HIT_COOLDOWN_FRAMES;
    isTouched = true;
  }

  const lands = hasLanded(state, ball);
  resolveDecoys(state, isTouched || lands, emit);
  if (lands) {
    bounceOffFloor(state, ball, GROUND_FRICTION_LIVE);
    ball.isPowered = false;
    const scorer = sideAt(state, ball.x) === 0 ? 1 : 0;
    state.score[scorer] += 1;
    state.servingSide = scorer;
    state.phase = { kind: 'point', framesLeft: POINT_FRAMES, scorer };
    emit({ type: 'point', scorer, score: [state.score[0], state.score[1]] });
  }
}

/** The ball after a point: keeps bouncing on walls and sand, ignores the net and players. */
export function updateDeadBall(state: SimState): void {
  const ball = state.ball;
  ball.vy += BALL_GRAVITY;
  ball.x += ball.vx;
  ball.y += ball.vy;
  bounceOffWalls(ball, 1);
  if (hasLanded(state, ball)) bounceOffFloor(state, ball, GROUND_FRICTION_DEAD);
}
