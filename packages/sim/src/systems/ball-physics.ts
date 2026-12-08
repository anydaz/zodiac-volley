import { hitboxCentreAboveFeet, physicsOf } from '../characters/stats.ts';
import { BALL_GRAVITY, BALL_RADIUS, NET_HALF_WIDTH, WORLD_WIDTH } from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp, len } from '../math.ts';
import { bounceOffFences } from '../skills/show-jump.ts';
import type { BallState, PlayerState, SimState } from '../types.ts';
import { floorYAt, netTopYOf } from './court.ts';
import { ballAccelXOf, touchesIgnoredOf } from './effects.ts';

// How any ball flies and bounces: the real ball and a Rat's fake one share this, so they can't
// be told apart by how they move.

// Bounce tuning (prototype). Lower = more speed lost.
const WALL_BOUNCE = 0.9;
const NET_TOP_BOUNCE = 0.7;
/** Sideways kick off the net tape, away from the net centre line. */
const NET_TOP_KICK = 1.2;
/** Grace above the tape for counting a hit as "from above". */
const NET_TOP_GRACE = 4;
const NET_SIDE_BOUNCE = 0.6;
const FLOOR_BOUNCE = 0.45;
/** Wind can't push the ball faster than this. */
const WIND_MAX_SPEED = 14;

/** Centre of a player's hitbox (it drops while diving). */
export const hitboxCentreY = (p: PlayerState): number =>
  p.y - hitboxCentreAboveFeet(p.character, p.dive !== null);

/**
 * True if `p` may touch a ball this frame and `ball` overlaps their hitbox. A Rooster flapping
 * up to its perch can't touch anything.
 */
export function canTouch(state: SimState, p: PlayerState, ball: BallState): boolean {
  if (p.hitCooldownFrames > 0 || touchesIgnoredOf(state, p.side)) return false;
  const { radius } = physicsOf(p.character);
  return len(ball.x - p.x, ball.y - hitboxCentreY(p)) < BALL_RADIUS + radius;
}

/** True if the ball has reached the floor under it (raised on a Goat's Mountain). */
export const hasLanded = (state: SimState, ball: BallState): boolean =>
  ball.y + BALL_RADIUS >= floorYAt(state, ball.x);

/** Puts a landed ball on the floor under it and bounces it up, keeping `friction` of its vx. */
export function bounceOffFloor(state: SimState, ball: BallState, friction: number): void {
  ball.y = floorYAt(state, ball.x) - BALL_RADIUS;
  ball.vy = -Math.abs(ball.vy) * FLOOR_BOUNCE;
  ball.vx *= friction;
}

/** Returns whether the ball hit a wall. */
export function bounceOffWalls(ball: BallState, bounce: number = WALL_BOUNCE): boolean {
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
function bounceOffNet(ball: BallState, netX: number, netTopY: number): boolean {
  if (Math.abs(ball.x - netX) >= BALL_RADIUS + NET_HALF_WIDTH || ball.y + BALL_RADIUS <= netTopY) {
    return false;
  }
  const prevX = ball.x - ball.vx;
  const prevY = ball.y - ball.vy;
  if (prevY + BALL_RADIUS <= netTopY + NET_TOP_GRACE && ball.vy > 0) {
    ball.y = netTopY - BALL_RADIUS;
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

/** One frame of flight in a live rally: gravity, wind, then walls, net and a Horse's fence. */
export function flyLiveBall(state: SimState, ball: BallState, emit: Emit): void {
  ball.vy += BALL_GRAVITY;
  const windAccel = ballAccelXOf(state);
  if (windAccel !== null) {
    ball.vx = clamp(ball.vx + windAccel, -WIND_MAX_SPEED, WIND_MAX_SPEED);
  }
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (bounceOffWalls(ball)) emit({ type: 'bounce', surface: 'wall' });
  if (bounceOffNet(ball, state.net.x, netTopYOf(state))) emit({ type: 'bounce', surface: 'net' });
  const fenceOwner = bounceOffFences(state, ball);
  if (fenceOwner !== null) emit({ type: 'fenceBonk', side: fenceOwner });
}
