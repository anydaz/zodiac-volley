import { physicsOf } from '../characters/stats.ts';
import { BALL_RADIUS, NET_HALF_WIDTH, WORLD_WIDTH } from '../constants.ts';
import type { Emit } from '../events.ts';
import { feetRangeX, floorYOf } from '../systems/court.ts';
import { secToFrames } from '../time.ts';
import type { BallState, PlayerState, Side, SimState } from '../types.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type ShowFence = EffectOf<'showFence'>;

/**
 * How wide a player is against the fence, as a share of their hitbox radius: their legs, not
 * their whole round body. Higher = a longer jump is needed to clear it.
 */
export const FENCE_BODY_SHARE = 0.4;
// Ball bounces off the fence, like off the net. Lower = more speed lost.
const FENCE_TOP_BOUNCE = 0.7;
const FENCE_SIDE_BOUNCE = 0.6;
/** Sideways kick off the top pole, away from the fence centre, so a ball never rests on it. */
const FENCE_TOP_KICK = 1.2;
/** Grace above the top pole for counting a ball as coming down onto it. */
const FENCE_TOP_GRACE = 4;
/** A player this close to the fence's side (px) was already against it: no new bonk. */
const FENCE_CONTACT_PX = 0.5;

/** Where a fence stands this frame: centre x, half width, top pole and floor y. */
export type FenceBox = {
  readonly x: number;
  readonly halfWidth: number;
  readonly topY: number;
  readonly floorY: number;
};

/** x of the middle of `side`'s half, between the wall and the net (follows an Ox's Plow). */
export function fenceXOn(state: SimState, side: Side): number {
  const netX = state.net.x;
  return side === 0 ? (netX - NET_HALF_WIDTH) / 2 : (netX + NET_HALF_WIDTH + WORLD_WIDTH) / 2;
}

/** The Horse's fence standing on `side`'s court (an opponent's), if any. */
export function showFenceOn(state: SimState, side: Side): ShowFence | undefined {
  return state.effects.find((e): e is ShowFence => e.kind === 'showFence' && e.owner !== side);
}

/** Where the fence on `side`'s court is this frame: on its floor (raised by a Goat's Mountain). */
export function fenceBoxOn(state: SimState, side: Side): FenceBox | null {
  const fence = showFenceOn(state, side);
  if (!fence) return null;
  const floorY = floorYOf(state, side);
  return {
    x: fenceXOn(state, side),
    halfWidth: fence.halfWidthPx,
    topY: floorY - fence.heightPx,
    floorY,
  };
}

/** Half the width a player takes against a fence, px. */
export const fenceBodyHalfOf = (p: PlayerState): number =>
  physicsOf(p.character).radius * FENCE_BODY_SHARE;

/**
 * Horse: neighs and stamps, then a show-jumping fence drops into the middle of the opponent's
 * half for `durationSec` of live play. Their players must jump it; balls bounce off it. Any time
 * in live play, ball on either side. The cooldown starts once the fence goes.
 */
export const showJumpSkill: SkillModule<'showJump'> = {
  id: 'showJump',
  fire({ state, self }, spec) {
    state.effects = state.effects.filter((e) => !(e.kind === 'showFence' && e.owner === self.side));
    state.effects.push({
      kind: 'showFence',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      heightPx: spec.fenceHeightPx,
      halfWidthPx: spec.fenceHalfWidthPx,
    });
  },
};

// Counted down by `updateShowFence`, which also ends it with the rally (with a vanish event).
export const showFenceEffect: EffectModule<'showFence'> = {
  kind: 'showFence',
  countdown: 'never',
  holdsOwnerCooldown: true,
};

/**
 * Called once per frame for the Horse's side: counts its fence down in live play and removes it
 * when its time is up or the rally is over, with a puff where it stood.
 */
export function updateShowFence(state: SimState, side: Side, emit: Emit): void {
  const fence = state.effects.find(
    (e): e is ShowFence => e.kind === 'showFence' && e.owner === side,
  );
  if (!fence) return;
  const isLive = state.phase.kind === 'play';
  if (isLive) fence.framesLeft -= 1;
  if (isLive && fence.framesLeft > 0) return;
  const target: Side = side === 0 ? 1 : 0;
  state.effects = state.effects.filter((e) => e !== fence);
  emit({ type: 'fenceVanish', side, x: fenceXOn(state, target), y: floorYOf(state, target) });
}

/**
 * Keeps `p` out of a fence on their court after they moved from (prevX, prevY). Feet above the
 * top pole clear it. Otherwise they are put back on the side they came from (or, landing on it
 * from above or caught by a sliding fence, moved off to the side their centre is on) and lose
 * their dive. Running or falling into it is a bonk; leaning on it again is not.
 */
export function blockByFence(
  state: SimState,
  p: PlayerState,
  prevX: number,
  prevY: number,
  emit: Emit,
): void {
  const box = fenceBoxOn(state, p.side);
  if (!box || p.y <= box.topY) return;
  const reach = box.halfWidth + fenceBodyHalfOf(p);
  if (Math.abs(p.x - box.x) >= reach) return;
  const isFromAbove = prevY <= box.topY;
  const prevGap = Math.abs(prevX - box.x) - reach;
  const isFromBeside = !isFromAbove && prevGap >= 0;
  const dir = (isFromBeside ? prevX : p.x) < box.x ? -1 : 1;
  // Never pushed out of the court: if that side has no room, the other one.
  const range = feetRangeX(state, p);
  let x = box.x + dir * reach;
  if (x < range.min || x > range.max) x = box.x - dir * reach;
  p.x = x;
  p.dive = null;
  if (isFromAbove || (isFromBeside && prevGap >= FENCE_CONTACT_PX)) {
    emit({ type: 'fenceBonk', side: p.side === 0 ? 1 : 0 });
  }
}

/**
 * Bounces `ball` off any fence it overlaps: up off the top pole if it came down onto it,
 * otherwise back off the side it came from. Returns the owner of the fence it hit, or `null`.
 */
export function bounceOffFences(state: SimState, ball: BallState): Side | null {
  let hitOwner: Side | null = null;
  for (const side of [0, 1] as const) {
    const box = fenceBoxOn(state, side);
    if (!box) continue;
    const reach = box.halfWidth + BALL_RADIUS;
    if (Math.abs(ball.x - box.x) >= reach || ball.y + BALL_RADIUS <= box.topY) continue;
    const prevX = ball.x - ball.vx;
    const prevY = ball.y - ball.vy;
    if (prevY + BALL_RADIUS <= box.topY + FENCE_TOP_GRACE && ball.vy > 0) {
      ball.y = box.topY - BALL_RADIUS;
      ball.vy = -Math.abs(ball.vy) * FENCE_TOP_BOUNCE;
      ball.vx += (ball.x < box.x ? -1 : 1) * FENCE_TOP_KICK;
    } else {
      const fromSide = prevX < box.x ? -1 : 1;
      ball.x = box.x + fromSide * reach;
      ball.vx = fromSide * Math.abs(ball.vx) * FENCE_SIDE_BOUNCE;
    }
    ball.isPowered = false;
    hitOwner = side === 0 ? 1 : 0;
  }
  return hitOwner;
}
