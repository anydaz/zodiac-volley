import { hitboxCentreAboveFeet, physicsOf } from '../characters/stats.ts';
import {
  BALL_GRAVITY,
  BALL_RADIUS,
  GROUND_Y,
  HIT_COOLDOWN_FRAMES,
  NET_HALF_WIDTH,
  NET_TOP_Y,
  POINT_FRAMES,
  WORLD_WIDTH,
} from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp, len } from '../math.ts';
import { nextRange } from '../rng.ts';
import type { BallState, PerSide, PlayerState, SimState } from '../types.ts';
import type { SpikeBoost } from '../skills/skill-module.ts';
import { ballAccelXOf, spikeBoostOf } from './effects.ts';
import type { Intent } from './intent.ts';

// Bounce tuning (prototype). Lower = more speed lost.
const WALL_BOUNCE = 0.9;
const NET_TOP_BOUNCE = 0.7;
/** Sideways kick off the net tape, away from the net centre line. */
const NET_TOP_KICK = 1.2;
/** Grace above the tape for counting a hit as "from above". */
const NET_TOP_GRACE = 4;
const NET_SIDE_BOUNCE = 0.6;
const GROUND_BOUNCE = 0.45;
const GROUND_FRICTION_LIVE = 0.6;
const GROUND_FRICTION_DEAD = 0.7;
/** Wind can't push the ball faster than this. */
const WIND_MAX_SPEED = 14;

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

/** Centre of a player's hitbox (it drops while diving). */
export const hitboxCentreY = (p: PlayerState): number =>
  p.y - hitboxCentreAboveFeet(p.character, p.dive !== null);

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

  if (p.stoneFrames > 0) {
    // A statue only deflects.
    ball.vx = clamp((dx / radius) * STONE_DEFLECT_SPEED, -STONE_DEFLECT_MAX, STONE_DEFLECT_MAX);
    ball.vy = STONE_DEFLECT_UP_SPEED;
    ball.isPowered = false;
    emit({ type: 'deflect', side: p.side });
  } else if (p.spikeFrames > 0) {
    // Armed in the air, or from the ground during a Horse's dash combo.
    const v = spikeVelocity(p, intent, spikeBoostOf(state, p.side));
    ball.vx = v.vx;
    ball.vy = v.vy;
    ball.isPowered = true;
    emit({ type: 'spike', side: p.side });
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

/** Returns whether the ball hit a wall. */
function bounceOffWalls(ball: BallState, bounce: number): boolean {
  if (ball.x < BALL_RADIUS) {
    ball.x = BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * bounce;
    ball.isPowered = false;
    return true;
  }
  if (ball.x > WORLD_WIDTH - BALL_RADIUS) {
    ball.x = WORLD_WIDTH - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * bounce;
    ball.isPowered = false;
    return true;
  }
  return false;
}

/** Returns whether the ball hit the net. */
function bounceOffNet(ball: BallState, netX: number): boolean {
  if (
    Math.abs(ball.x - netX) >= BALL_RADIUS + NET_HALF_WIDTH ||
    ball.y + BALL_RADIUS <= NET_TOP_Y
  ) {
    return false;
  }
  const prevX = ball.x - ball.vx;
  const prevY = ball.y - ball.vy;
  if (prevY + BALL_RADIUS <= NET_TOP_Y + NET_TOP_GRACE && ball.vy > 0) {
    ball.y = NET_TOP_Y - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * NET_TOP_BOUNCE;
    ball.vx += (ball.x < netX ? -1 : 1) * NET_TOP_KICK;
  } else {
    const fromSide = prevX < netX ? -1 : 1;
    ball.x = netX + fromSide * (BALL_RADIUS + NET_HALF_WIDTH);
    ball.vx = fromSide * Math.abs(ball.vx) * NET_SIDE_BOUNCE;
  }
  ball.isPowered = false;
  return true;
}

/** One frame of a live rally: forces, walls, net, player touches, and scoring on the sand. */
export function updateLiveBall(state: SimState, intents: PerSide<Intent>, emit: Emit): void {
  const ball = state.ball;
  ball.vy += BALL_GRAVITY;
  const windAccel = ballAccelXOf(state);
  if (windAccel !== null) {
    ball.vx = clamp(ball.vx + windAccel, -WIND_MAX_SPEED, WIND_MAX_SPEED);
  }
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (bounceOffWalls(ball, WALL_BOUNCE)) emit({ type: 'bounce', surface: 'wall' });
  if (bounceOffNet(ball, state.net.x)) emit({ type: 'bounce', surface: 'net' });

  for (const p of state.players) {
    if (p.hitCooldownFrames > 0) continue;
    const { radius } = physicsOf(p.character);
    if (len(ball.x - p.x, ball.y - hitboxCentreY(p)) < BALL_RADIUS + radius) {
      touchBall(state, p, intents[p.side], emit);
    }
  }

  if (ball.y + BALL_RADIUS >= GROUND_Y) {
    ball.y = GROUND_Y - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * GROUND_BOUNCE;
    ball.vx *= GROUND_FRICTION_LIVE;
    ball.isPowered = false;
    const scorer = ball.x < state.net.x ? 1 : 0;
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
  if (ball.y + BALL_RADIUS >= GROUND_Y) {
    ball.y = GROUND_Y - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * GROUND_BOUNCE;
    ball.vx *= GROUND_FRICTION_DEAD;
  }
}
