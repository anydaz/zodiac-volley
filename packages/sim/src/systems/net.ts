import { BALL_RADIUS, NET_CENTER_X, NET_HALF_WIDTH, NET_RETURN_SPEED } from '../constants.ts';
import { moveToward, sign } from '../math.ts';
import { keepPerchersOnNet } from '../skills/roosters-perch.ts';
import type { SimState } from '../types.ts';
import { netTopYOf } from './court.ts';
import { countDownEffects, netPullOf } from './effects.ts';

/**
 * Slides the net toward where skills hold it (or back to the centre), dragging the ball along
 * and carrying a perched Rooster.
 */
export function updateNet(state: SimState): void {
  const pull = netPullOf(state);
  countDownEffects(state, 'everyFrame');
  const prevX = state.net.x;
  state.net.x = moveToward(prevX, pull?.targetX ?? NET_CENTER_X, pull?.speed ?? NET_RETURN_SPEED);
  const moved = sign(state.net.x - prevX);
  const ball = state.ball;
  const touching =
    Math.abs(ball.x - state.net.x) < BALL_RADIUS + NET_HALF_WIDTH &&
    ball.y + BALL_RADIUS > netTopYOf(state);
  if (moved !== 0 && touching) ball.x = state.net.x + moved * (BALL_RADIUS + NET_HALF_WIDTH + 1);
  keepPerchersOnNet(state);
}
