import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import {
  BALL_GRAVITY,
  BALL_RADIUS,
  HIT_COOLDOWN_FRAMES,
  NET_CENTER_X,
  NET_HALF_WIDTH,
  NET_TOP_Y,
  WORLD_WIDTH,
} from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp } from '../math.ts';
import { floorYOf, netTopYOf, sideAt } from '../systems/court.ts';
import { netPullOf } from '../systems/effects.ts';
import type { Intent } from '../systems/intent.ts';
import { spikeVelocity, towardNetOf } from '../systems/spike.ts';
import { secToFrames } from '../time.ts';
import type { PerSide, PlayerState, Side, SimState } from '../types.ts';
import { fenceBoxOn } from './show-jump.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';
import type { SpecOf, SpitAim } from './skill-spec.ts';

type Fetch = EffectOf<'fetch'>;
type FetchCarry = Fetch & { readonly stage: 'carry' };

// Where the mouth is, as a share of the hitbox radius: forward (toward the net) and up from the
// feet. The carried ball's centre sits here.
const MOUTH_FORWARD_SHARE = 1;
const MOUTH_UP_SHARE = 1.4;
/**
 * A solved spit (lob, dink, auto-spit) leaves the mouth at least this far (px) behind the net's
 * near edge (and a Horse's fence when it's below its top): from right against the net no arc
 * could clear the tape. Lower = spits from closer, but those must pop up very high.
 */
const SPIT_NET_GAP_PX = 30;
/**
 * The spit lands between these multiples of the ball's distance to the net, past the net: a
 * dink from the back court can't drop dead behind the tape, and a deep drive from the net would
 * have to go sky high.
 */
const SPIT_MIN_LAND_RATIO = 0.4;
const SPIT_MAX_LAND_RATIO = 3;
/**
 * Longest a spit flies, frames. The net's gap keeps every spit over the net well inside it; only
 * a ball skimming just over a Horse's fence top, right next to it, would need longer (and may
 * bonk the fence instead).
 */
const SPIT_MAX_FRAMES = 150;
/** Sideways speed of a flat spike held toward the net, before power (see `spikeVelocity`). */
const FLAT_SPIKE_VX = 17;

/** The Fetch! effect `side`'s Dog has: armed and waiting, or carrying the ball. */
export function fetchOf(state: SimState, side: Side): Fetch | undefined {
  return state.effects.find((e): e is Fetch => e.kind === 'fetch' && e.owner === side);
}

/** The ball `side`'s Dog is carrying in its mouth, if it is. */
export function fetchCarryOf(state: SimState, side: Side): FetchCarry | undefined {
  const fetch = fetchOf(state, side);
  return fetch?.stage === 'carry' ? fetch : undefined;
}

/** The Dog carrying the ball, if one is. */
export function ballCarrierOf(state: SimState): PlayerState | undefined {
  return state.players.find((p) => fetchCarryOf(state, p.side) !== undefined);
}

/**
 * Dog: arms Fetch!. Its next touch of the ball on its own side is a catch: the ball sticks in
 * its mouth and it carries it for up to `carrySec` of live play, running and jumping (no dive),
 * then spits it over the net, on hit or by itself when time runs out. Any time in live play,
 * ground or air, ball on either side. The cooldown is held until the spit.
 */
export const fetchSkill: SkillModule<'fetch'> = {
  id: 'fetch',
  fire({ state, self }) {
    state.effects.push({ kind: 'fetch', owner: self.side, stage: 'armed' });
  },
};

// Ends with the rally (armed or carrying). The carry is counted down by `carryFetchedBall`.
export const fetchEffect: EffectModule<'fetch'> = {
  kind: 'fetch',
  countdown: 'never',
  holdsOwnerCooldown: true,
  isArmed: (effect) => effect.stage === 'armed',
  // Height grows with the take-off speed squared.
  ownerJumpScale: (effect) =>
    effect.stage === 'carry' ? Math.sqrt(fetchSpecOf('dog').carryJumpHeightShare) : 1,
};

/** The Fetch! tuning of an animal that has it. */
function fetchSpecOf(character: PlayerState['character']): SpecOf<'fetch'> {
  const spec = CHARACTERS[character].skill;
  if (spec.id !== 'fetch') throw new Error(`${character} has no Fetch!`);
  return spec;
}

/**
 * Where the carried ball's centre is for a Dog at `p`: in its mouth, but never through the net
 * or a Horse's fence it's standing against: it stays `gapPx` short of them on the Dog's side.
 */
function mouthOf(state: SimState, p: PlayerState, gapPx = 0): { x: number; y: number } {
  const { radius } = physicsOf(p.character);
  const dir = towardNetOf(p);
  const y = p.y - radius * MOUTH_UP_SHARE;
  // Furthest forward the ball may be, as a distance toward the net.
  let maxU = (state.net.x - p.x) * dir - (NET_HALF_WIDTH + BALL_RADIUS + gapPx);
  const fence = fenceBoxOn(state, p.side);
  const fenceU = fence ? (fence.x - p.x) * dir : 0;
  if (fence && fenceU > 0 && y + BALL_RADIUS > fence.topY) {
    maxU = Math.min(maxU, fenceU - fence.halfWidth - BALL_RADIUS - gapPx);
  }
  return { x: p.x + dir * Math.min(radius * MOUTH_FORWARD_SHARE, maxU), y };
}

/**
 * Called on `p`'s touch of the real ball: if their Fetch! is armed and the ball is on their
 * side, it's a catch (the ball stops in their mouth) and returns true.
 */
export function tryFetchCatch(state: SimState, p: PlayerState, emit: Emit): boolean {
  const fetch = fetchOf(state, p.side);
  if (fetch?.stage !== 'armed' || sideAt(state, state.ball.x) !== p.side) return false;
  const { carrySec } = fetchSpecOf(p.character);
  state.effects = state.effects.map((e) =>
    e === fetch
      ? { kind: 'fetch', owner: p.side, stage: 'carry', framesLeft: secToFrames(carrySec) }
      : e,
  );
  // Nothing half-swung or mid-dive survives a mouthful of ball.
  p.spikeFrames = 0;
  p.dive = null;
  const ball = state.ball;
  const mouth = mouthOf(state, p);
  ball.x = mouth.x;
  ball.y = mouth.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.isPowered = false;
  emit({ type: 'fetchCatch', side: p.side, x: mouth.x, y: mouth.y });
  return true;
}

/**
 * One live frame of a carried ball, before the ball would fly: it sits in the Dog's mouth and
 * nobody can touch it. On hit (not while stone) the Dog shoots it with the held direction:
 * toward the net, or with Down in the air, it's a powered spike or drive aimed like a spike
 * (`fetchShotVelocity`), so it may hit the net; otherwise it's a solved lob (none) or dink
 * (away) that always clears. When the carry runs out it spits by itself, always solved.
 * Returns true while the ball was carried this frame (including the spit frame: it flies from
 * the next one).
 */
export function carryFetchedBall(state: SimState, intents: PerSide<Intent>, emit: Emit): boolean {
  const dog = ballCarrierOf(state);
  if (!dog) return false;
  const carry = fetchCarryOf(state, dog.side);
  if (!carry) return false;
  carry.framesLeft -= 1;
  const ball = state.ball;
  const mouth = mouthOf(state, dog);
  ball.x = mouth.x;
  ball.y = mouth.y;
  ball.vx = 0;
  ball.vy = 0;

  const intent = intents[dog.side];
  const isShot = intent.hitPressed && dog.stoneFrames === 0;
  if (!isShot && carry.framesLeft > 0) return true;
  const dir = towardNetOf(dog);
  const aim: -1 | 0 | 1 = intent.x === 0 ? 0 : intent.x === dir ? 1 : -1;
  const isPowered = isShot && (aim === 1 || (intent.down && dog.isAirborne));
  if (!isPowered) {
    // A solved spit pops out a little back from the net, where an arc can clear it.
    ball.x = mouthOf(state, dog, SPIT_NET_GAP_PX).x;
  }
  const v = isPowered ? fetchShotVelocity(dog, intent) : spitVelocity(state, dog, aim);
  ball.vx = v.vx;
  ball.vy = v.vy;
  ball.isPowered = isPowered;
  state.effects = state.effects.filter((e) => e !== carry);
  dog.hitCooldownFrames = HIT_COOLDOWN_FRAMES;
  // Before the spit, so the client still counts its flight as a spit's.
  if (isPowered) emit({ type: 'spike', side: dog.side });
  emit({ type: 'fetchSpit', side: dog.side, aim, x: ball.x, y: ball.y });
  return true;
}

/**
 * Ball velocity for `dog`'s powered shot with `aim` (spike with Down, drive without): a Tiger's
 * spike with the same aim, `shotTigerScale` times as fast. Not solved for the net.
 */
export function fetchShotVelocity(
  dog: PlayerState,
  aim: Pick<Intent, 'x' | 'up' | 'down'>,
): { vx: number; vy: number } {
  const scale =
    (fetchSpecOf(dog.character).shotTigerScale * physicsOf('tiger').power) /
    physicsOf(dog.character).power;
  return spikeVelocity(dog, aim, { speedScale: scale, dropBoost: 0 });
}

/** The spit tuning for an aim: 1 = held toward the net, 0 = none, -1 = held away. */
function spitAimOf(p: PlayerState, aim: -1 | 0 | 1): SpitAim {
  const spec = fetchSpecOf(p.character);
  return aim === 1 ? spec.spitForward : aim === 0 ? spec.spitNone : spec.spitBack;
}

/** The net top at its highest while the ball flies: a Goat's Mountain may still be rising. */
function highestNetTopYOf(state: SimState): number {
  let rise = 0;
  for (const e of state.effects) if (e.kind === 'mountain') rise = Math.max(rise, e.heightPx);
  return Math.min(netTopYOf(state), NET_TOP_Y - rise);
}

/**
 * Ball velocity for `dog`'s spit from where the ball is now, with `aim` (1 = toward the net, 0
 * = none, -1 = away). It lands at the aim's depth in the opponent's court on the flattest arc
 * that passes the aim's clearance above every obstacle on the way: the net (over the whole
 * stretch an Ox's Plow may slide it across, at its top, as high as a Goat's Mountain raises it) and a
 * Horse's fence in the Dog's half. Never faster sideways than the Dog's flat spike.
 *
 * The sim's ball moves `vy += g; y += vy; x += vx` per frame, so after `m` frames
 * `y = y0 + m·vy0 + g·m(m+1)/2`. For a flight of `n` frames landing at `yL`, the ball is
 * `(g/2)·f(1-f)·n²` above the straight line from start to landing at the fraction `f` of the
 * way, so each obstacle edge gives a minimum `n` in closed form. A Dragon's wind isn't allowed
 * for.
 */
export function spitVelocity(
  state: SimState,
  dog: PlayerState,
  aim: -1 | 0 | 1,
): { vx: number; vy: number } {
  const tuning = spitAimOf(dog, aim);
  const ball = state.ball;
  const dir = dog.side === 0 ? 1 : -1;
  // Distances forward from the ball, toward the opponent's wall.
  const toU = (x: number): number => (x - ball.x) * dir;
  // Everywhere the net may be while the ball flies, ahead of the ball: where it is (always
  // ahead), where a Plow pulls it, and the centre it slides back to.
  const netUs = [state.net.x, netPullOf(state)?.targetX ?? NET_CENTER_X, NET_CENTER_X]
    .map(toU)
    .filter((u) => u >= toU(state.net.x) || u - NET_HALF_WIDTH - BALL_RADIUS > SPIT_NET_GAP_PX);
  const netNearU = Math.min(...netUs) - NET_HALF_WIDTH - BALL_RADIUS;
  const netFarU = Math.max(...netUs) + NET_HALF_WIDTH + BALL_RADIUS;
  const wallU = toU(dir === 1 ? WORLD_WIDTH : 0) - BALL_RADIUS;

  const opponentSide: Side = dog.side === 0 ? 1 : 0;
  // Measured from the net's furthest spot, so a net sliding back can't sweep up the landing.
  const shareU = netFarU + (wallU - netFarU) * tuning.landShare;
  const landU = Math.min(
    clamp(
      shareU,
      netFarU + netNearU * SPIT_MIN_LAND_RATIO,
      netFarU + netNearU * SPIT_MAX_LAND_RATIO,
    ),
    wallU - 1,
  );
  const landY = floorYOf(state, opponentSide) - BALL_RADIUS;
  const drop = landY - ball.y;

  // Each obstacle edge the ball passes: how far along (px) and the highest the ball's centre
  // may be there.
  const edges: { u: number; maxY: number }[] = [];
  const netMaxY = highestNetTopYOf(state) - BALL_RADIUS - tuning.clearancePx;
  edges.push({ u: netNearU, maxY: netMaxY }, { u: netFarU, maxY: netMaxY });
  const fence = fenceBoxOn(state, dog.side);
  if (fence) {
    const fenceMaxY = fence.topY - BALL_RADIUS - tuning.clearancePx;
    const halfU = fence.halfWidth + BALL_RADIUS;
    edges.push(
      { u: toU(fence.x) - halfU, maxY: fenceMaxY },
      { u: toU(fence.x) + halfU, maxY: fenceMaxY },
    );
  }

  const { power } = physicsOf(dog.character);
  // Never faster sideways than its flat forward spike.
  let frames = landU / (FLAT_SPIKE_VX * power);
  for (const edge of edges) {
    if (edge.u <= 0 || edge.u >= landU) continue;
    const f = edge.u / landU;
    const lift = ball.y + f * drop - edge.maxY;
    if (lift > 0) frames = Math.max(frames, Math.sqrt((2 * lift) / (BALL_GRAVITY * f * (1 - f))));
  }
  frames = Math.min(frames, SPIT_MAX_FRAMES);
  return {
    vx: (dir * landU) / frames,
    vy: (drop - (BALL_GRAVITY * frames * (frames + 1)) / 2) / frames,
  };
}
