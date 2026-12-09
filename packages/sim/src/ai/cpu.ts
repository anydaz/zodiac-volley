import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import {
  BALL_GRAVITY,
  BALL_RADIUS,
  HIT_COOLDOWN_FRAMES,
  NET_HALF_WIDTH,
  PLAYER_EDGE_MARGIN,
  PLAYER_GRAVITY,
  SERVE_FRAMES,
  WORLD_WIDTH,
} from '../constants.ts';
import { Button, isHeld, NO_INPUT, type InputFrame } from '../input.ts';
import { clamp, len, sign } from '../math.ts';
import { nextChance, nextInt, nextRange, seedRng } from '../rng.ts';
import { ballAccelXOf, jumpScaleOf, spikeBoostOf } from '../systems/effects.ts';
import { decoyBallsOf } from '../skills/decoy-split.ts';
import {
  HAIR_CLONE_COUNT,
  TOWER_RISE_FRAMES,
  TOWER_SPEED_SCALE,
  topCloneOf,
  hairCloneTowerOf,
} from '../skills/hair-clone.ts';
import { fetchCarryOf, fetchOf, fetchShotVelocity } from '../skills/fetch.ts';
import { mudBathOn, mudOn } from '../skills/mud-bath.ts';
import { isPerched, nestTopYOf } from '../skills/roosters-perch.ts';
import { fenceBodyHalfOf, fenceBoxOn, fenceXOn, showFenceOn } from '../skills/show-jump.ts';
import { panicOn, roarWaveOf } from '../skills/terrifying-roar.ts';
import type { SpecOf } from '../skills/skill-spec.ts';
import { spikeVelocity, towardNetOf } from '../systems/ball.ts';
import { feetRangeX, floorYAt, floorYOf, netTopYOf } from '../systems/court.ts';
import type { PlayerState, RngState, Side, SimState } from '../types.ts';

/** Which way to aim a spike: the held direction and up/down at the moment of the hit. */
export type SpikeAim = { readonly x: -1 | 0 | 1; readonly up: boolean; readonly down: boolean };

/**
 * The CPU's own memory. It has its own RNG stream, so CPU decisions never change the match's
 * random numbers (a CPU match and a human match with the same seed stay comparable).
 * Plain data: snapshot it alongside `SimState` if the CPU ever runs under rollback.
 */
export type CpuBrain = {
  rng: RngState;
  /** Random offset on where to send the ball, re-rolled after every touch. */
  aimOffsetX: number;
  /** Whether to jump for a spike this time, re-rolled after every touch. */
  goesForSpike: boolean;
  /** Spike aim chosen when it pressed hit, held while the spike window lasts. */
  spikeAim: SpikeAim | null;
  /**
   * After an opponent Rat's ball splits: whether this CPU guessed the fake one and chases it.
   * `null` while no fake is in play.
   */
  chasesDecoy: boolean | null;
  /**
   * While panicked by a Tiger's roar: frames left before it works out that left and right are
   * swapped (then it pushes the other way). `null` while not panicked.
   */
  panicConfusedFrames: number | null;
  /**
   * While its Dog carries the ball: whether it goes to the net to spike it (else it spits from
   * the back court). `null` while not carrying.
   */
  fetchGoesForSpike: boolean | null;
};

// Behaviour tuning (prototype). Higher = more aggressive.
const SPIKE_CHANCE = 0.55;
const AIM_OFFSET_RANGE = 20;
const SPIKE_MAX_DISTANCE_FROM_NET = 280;
const SPIKE_REACH = 60;
const SKILL_CHANCE_PER_FRAME = {
  plow: 0.012,
  stoneGaze: 0.03,
  moonLeap: 0.5,
  stormWind: 0.12,
  showJump: 0.05,
  decoySplit: 0.1,
  mountain: 0.03,
  roostersPerch: 0.15,
  terrifyingRoar: 0.05,
  hairClone: 0.3,
  mudBath: 0.08,
  fetch: 0.1,
};
/** The CPU can't tell a Rat's two balls apart either: the chance it chases the fake one. */
const CHASES_DECOY_CHANCE = 0.5;
const STORM_WIND_RANGE = 170;
/** How far past the flap the Rooster looks for a ball to play from the post, frames. */
const PERCH_LOOKAHEAD_FRAMES = 40;
/** How far from the hitbox (sideways) a ball still counts as reachable from the post, px. */
const PERCH_REACH_PX = 30;
/** How long a panicked CPU runs the wrong way before it works out the swap. Higher = worse. */
const PANIC_CONFUSED_FRAMES = 45;
const MOVE_DEADZONE = 4;
/**
 * Where a CPU Dog spits from: this share of its half back from the net. From the back court the
 * drive is flat and fast. Lower = closer to the net, where spits must loop higher.
 */
const FETCH_SPOT_SHARE = 0.8;
/** Close enough to the spot to spit, px. */
const FETCH_SPOT_REACH_PX = 24;
/** Chance per frame at the spot that it spits now; it lingers otherwise. Higher = quicker. */
const FETCH_SPIT_CHANCE = 0.25;
/** Spits by this many frames before the carry runs out, wherever it is. */
const FETCH_SPIT_LATEST_FRAMES = 8;
/** Chance a CPU Dog with the ball goes to the net to spike it. Higher = more spikes. */
const FETCH_SPIKE_CHANCE = 0.7;
/**
 * It jumps when it's this share of the jump's rising frames from the net, so it reaches the net
 * about at the top. Higher = jumps earlier, further back.
 */
const FETCH_JUMP_LEAD_SHARE = 0.5;
/** Considers spiking once it's rising slower than this, px per frame (near the top). */
const FETCH_SPIKE_MAX_RISE = 3;
/** The spike must pass this far above the tape (ball bottom), px. */
const FETCH_SPIKE_NET_MARGIN_PX = 6;
/**
 * Share of a spike's flight the receiver is assumed to spend running to it (the rest is
 * reacting). Higher = the Dog waits for a more open spot.
 */
const FETCH_RECEIVER_RUN_SHARE = 0.85;
/** How far ahead it follows a spike in the forecast, frames. */
const FETCH_SPIKE_FORECAST_FRAMES = 60;

/** A CPU brain for `side`, seeded from the match seed on a separate stream. */
export function createCpuBrain(matchSeed: number, side: Side): CpuBrain {
  // Murmur3 finaliser: a well-mixed, different uint32 per side.
  let h = (matchSeed ^ Math.imul(side + 1, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return {
    rng: seedRng((h ^ (h >>> 16)) >>> 0),
    aimOffsetX: 0,
    goesForSpike: true,
    spikeAim: null,
    chasesDecoy: null,
    panicConfusedFrames: null,
    fetchGoesForSpike: null,
  };
}

const onSide = (state: SimState, side: Side, x: number): boolean =>
  side === 0 ? x < state.net.x : x > state.net.x;

const reroll = (brain: CpuBrain): void => {
  brain.aimOffsetX = nextRange(brain, -AIM_OFFSET_RANGE, AIM_OFFSET_RANGE);
  brain.goesForSpike = nextChance(brain, SPIKE_CHANCE);
};

/** Where the ball will cross height `levelY` on its way down (walls bounce, the net is ignored). */
export function predictLandingX(state: SimState, levelY: number): number {
  return predictLanding(state, levelY).x;
}

/** Where and in how many frames the ball will cross height `levelY` on its way down. */
function predictLanding(state: SimState, levelY: number): { x: number; frames: number } {
  let { x, y, vx, vy } = state.ball;
  const windAccel = ballAccelXOf(state) ?? 0;
  let frames = 0;
  for (; frames < 400; frames++) {
    if (vy > 0 && y >= levelY) break;
    vy += BALL_GRAVITY;
    x += vx;
    y += vy;
    vx += windAccel;
    if (x < BALL_RADIUS) {
      x = BALL_RADIUS;
      vx = -vx;
    }
    if (x > WORLD_WIDTH - BALL_RADIUS) {
      x = WORLD_WIDTH - BALL_RADIUS;
      vx = -vx;
    }
  }
  return { x, frames };
}

/**
 * Where `p` lands from a jump: their floor, the nest for a perched Rooster, or its storey for
 * a Monkey tower's top clone (it rides the Monkey's jump).
 */
function standYOf(state: SimState, p: PlayerState): number {
  if (isPerched(state, p.side)) return netTopYOf(state);
  const floorY = floorYOf(state, p.side);
  const base = state.players[p.side];
  return p === base ? floorY : p.y + floorY - base.y;
}

/**
 * Would a jump now (optionally scaled, like under Moon Leap) meet the ball near the top of the
 * arc? With `anyTime`, meeting it anywhere on the way up or down counts (blocking from the post).
 */
function jumpWouldMeet(state: SimState, p: PlayerState, jumpScale = 1, anyTime = false): boolean {
  const { radius, jumpVelocity } = physicsOf(p.character);
  const bvx = state.ball.vx;
  let { x: bx, y: by, vy: bvy } = state.ball;
  const floorY = standYOf(state, p);
  let py = p.y;
  let pvy = jumpVelocity * jumpScale;
  for (let k = 0; k < 30; k++) {
    bvy += BALL_GRAVITY;
    bx += bvx;
    by += bvy;
    pvy += PLAYER_GRAVITY;
    py += pvy;
    if (py > floorY) return false;
    if ((anyTime || k > 6) && len(bx - p.x, by - (py - radius)) < radius + 18) return true;
  }
  return false;
}

/** Would a spike with `aim` clear the net and land in the opponent's court? */
function spikeLandsIn(state: SimState, p: PlayerState, aim: SpikeAim): boolean {
  const v = spikeVelocity(p, aim, spikeBoostOf(state, p.side));
  const windAccel = ballAccelXOf(state) ?? 0;
  const netX = state.net.x;
  const netTopY = netTopYOf(state);
  let { x, y } = state.ball;
  let { vx, vy } = v;
  for (let i = 0; i < 300; i++) {
    const px = x;
    vy += BALL_GRAVITY;
    vx += windAccel;
    x += vx;
    y += vy;
    if (x < BALL_RADIUS) {
      x = BALL_RADIUS;
      vx = -vx;
    }
    if (x > WORLD_WIDTH - BALL_RADIUS) {
      x = WORLD_WIDTH - BALL_RADIUS;
      vx = -vx;
    }
    if ((px - netX) * (x - netX) <= 0 && y + BALL_RADIUS > netTopY - 4) return false;
    if (y + BALL_RADIUS >= floorYAt(state, x)) return !onSide(state, p.side, x);
  }
  return false;
}

/** Frames a jump from the floor takes to lift the feet `heightPx` up, or `null` if it never does. */
function framesToRise(jumpVelocity: number, heightPx: number): number | null {
  let rise = 0;
  let vy = jumpVelocity;
  for (let k = 1; vy < 0; k++) {
    vy += PLAYER_GRAVITY;
    rise -= vy;
    if (rise > heightPx) return k;
  }
  return null;
}

/** `targetX`, or beside a Horse's fence on the near side if it falls inside it. */
function clearOfFence(state: SimState, p: PlayerState, targetX: number): number {
  const box = fenceBoxOn(state, p.side);
  if (!box) return targetX;
  const reach = box.halfWidth + fenceBodyHalfOf(p) + MOVE_DEADZONE;
  if (Math.abs(targetX - box.x) >= reach) return targetX;
  return box.x + (p.x < box.x ? -1 : 1) * reach;
}

/**
 * Should `p`, running toward `targetX` with `moveX`, jump a Horse's fence now? Yes when the
 * target is past the fence and the jump would get their feet over the top pole by the time they
 * reach it (or they are already against it).
 */
function shouldHurdle(
  state: SimState,
  p: PlayerState,
  moveX: -1 | 0 | 1,
  targetX: number,
): boolean {
  const box = fenceBoxOn(state, p.side);
  if (!box || moveX === 0 || p.isAirborne) return false;
  if ((box.x - p.x) * moveX <= 0 || (targetX - box.x) * moveX <= 0) return false;
  const gap = Math.abs(box.x - p.x) - box.halfWidth - fenceBodyHalfOf(p);
  const { runSpeed, jumpVelocity } = physicsOf(p.character);
  const speed = hairCloneTowerOf(state, p.side) ? runSpeed * TOWER_SPEED_SCALE : runSpeed;
  const riseFrames = framesToRise(jumpVelocity * jumpScaleOf(state, p.side), box.floorY - box.topY);
  return riseFrames === null || gap <= speed * riseFrames;
}

/**
 * Would a Rooster that flaps up now be able to play the ball from the post? Follows the ball
 * (walls bounce) past the flap and looks for it coming toward the net within a jump's reach of
 * the post.
 */
function perchWouldReach(state: SimState, p: PlayerState, spec: SpecOf<'roostersPerch'>): boolean {
  const { radius, jumpVelocity } = physicsOf(p.character);
  const netX = state.net.x;
  const top = nestTopYOf(state, spec);
  // Highest the hitbox centre gets in a jump from the nest.
  const reachY = top - radius - (jumpVelocity * jumpVelocity) / (2 * PLAYER_GRAVITY);
  let { x, y, vx, vy } = state.ball;
  for (let k = 1; k <= spec.flapFrames + PERCH_LOOKAHEAD_FRAMES; k++) {
    vy += BALL_GRAVITY;
    x += vx;
    y += vy;
    if (x < BALL_RADIUS || x > WORLD_WIDTH - BALL_RADIUS) vx = -vx;
    if (y + BALL_RADIUS >= floorYAt(state, x)) return false;
    const isComing = (x - netX) * vx < 0;
    if (k >= spec.flapFrames && isComing && Math.abs(x - netX) < radius + PERCH_REACH_PX) {
      return y >= reachY - BALL_RADIUS && y <= top - radius;
    }
  }
  return false;
}

/** A random spike aim that clears the net and lands in from where the ball is now, if any. */
function pickSpikeAim(state: SimState, p: PlayerState, brain: CpuBrain): SpikeAim | undefined {
  const dir = towardNetOf(p);
  const candidates: SpikeAim[] = [
    { x: dir, down: false, up: false },
    { x: 0, down: false, up: false },
    { x: dir, down: true, up: false },
    { x: 0, down: true, up: false },
    { x: 0, down: false, up: true },
  ];
  const aims = candidates.filter((aim) => spikeLandsIn(state, p, aim));
  return aims.length > 0 ? aims[nextInt(brain, aims.length)] : undefined;
}

function wantsSkill(state: SimState, p: PlayerState, brain: CpuBrain): boolean {
  if (p.skillCooldownFrames > 0 || p.castFrames > 0 || p.stoneFrames > 0) return false;
  if (state.phase.kind !== 'play') return false;
  const opponent = state.players[p.side === 0 ? 1 : 0];
  const ball = state.ball;
  const ballOnMySide = onSide(state, p.side, ball.x);
  const skill = CHARACTERS[p.character].skill;
  switch (skill.id) {
    case 'plow':
      return (
        !state.effects.some((e) => e.kind === 'plow') &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.plow)
      );
    case 'stoneGaze':
      return (
        opponent.stoneFrames === 0 &&
        ballOnMySide &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.stoneGaze)
      );
    case 'moonLeap':
      // Buff up when a higher jump would meet the ball: it's going for a steep spike.
      return (
        !p.isAirborne &&
        brain.goesForSpike &&
        ballOnMySide &&
        Math.abs(p.x - state.net.x) < SPIKE_MAX_DISTANCE_FROM_NET &&
        jumpWouldMeet(state, p, skill.jumpScale) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.moonLeap)
      );
    case 'stormWind': {
      const { radius } = physicsOf(p.character);
      return (
        !state.effects.some((e) => e.kind === 'stormWind') &&
        ballOnMySide &&
        len(ball.x - p.x, ball.y - (p.y - radius)) < STORM_WIND_RANGE &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.stormWind)
      );
    }
    case 'showJump': {
      // Drop the fence when the ball will come down on the opponent's side, across the middle
      // of their half from where they stand: they will have to jump it to get there.
      const fenceX = fenceXOn(state, opponent.side);
      const { radius } = physicsOf(opponent.character);
      const landingX = predictLandingX(state, floorYOf(state, opponent.side) - 2 * radius - 10);
      return (
        !showFenceOn(state, opponent.side) &&
        onSide(state, opponent.side, landingX) &&
        (opponent.x - fenceX) * (landingX - fenceX) < 0 &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.showJump)
      );
    }
    case 'decoySplit':
      // Arm the trick while the ball rises off its own touch: the wind-up won't cost the return.
      return ballOnMySide && ball.vy < 0 && nextChance(brain, SKILL_CHANCE_PER_FRAME.decoySplit);
    case 'mountain':
      // Raise the ground while the ball is away: the opponent's attack then has a higher net
      // to clear, and the Goat stands higher for the return.
      return (
        !ballOnMySide &&
        !state.effects.some((e) => e.kind === 'mountain' && e.owner === p.side) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.mountain)
      );
    case 'roostersPerch':
      // Flap up when the ball is coming to the net at a height it can take from the post.
      return (
        !p.isAirborne &&
        perchWouldReach(state, p, skill) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.roostersPerch)
      );
    case 'hairClone': {
      // Build the tower when the ball comes down on its side, near enough to the net to spike,
      // at the top clone's height, and the slower tower can still get under it once risen.
      const { radius, runSpeed } = physicsOf(p.character);
      // Each storey is two radii: feet on the hitbox top of the body below.
      const topFeetY = floorYOf(state, p.side) - HAIR_CLONE_COUNT * 2 * radius;
      const landing = predictLanding(state, topFeetY - 2 * radius - 10);
      const walkFrames = landing.frames - TOWER_RISE_FRAMES;
      const reach = runSpeed * TOWER_SPEED_SCALE * walkFrames + radius;
      return (
        walkFrames > 0 &&
        onSide(state, p.side, landing.x) &&
        Math.abs(landing.x - state.net.x) < SPIKE_MAX_DISTANCE_FROM_NET &&
        Math.abs(landing.x - p.x) <= reach &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.hairClone)
      );
    }
    case 'terrifyingRoar': {
      // Roar when the ball is heading to the opponent's side: panicked, they run the wrong way
      // to meet it. The wave can't be dodged, so it doesn't wait for them to land.
      const { radius } = physicsOf(opponent.character);
      const landingX = predictLandingX(state, floorYOf(state, opponent.side) - 2 * radius - 10);
      return (
        !roarWaveOf(state, p.side) &&
        !panicOn(state, opponent.side) &&
        onSide(state, opponent.side, landingX) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.terrifyingRoar)
      );
    }
    case 'mudBath': {
      // Splash when the ball is flying over to the opponent (best off its own attack): they
      // have to dig it out of the mud, with no jump to spike it back.
      const { radius } = physicsOf(opponent.character);
      const landingX = predictLandingX(state, floorYOf(state, opponent.side) - 2 * radius - 10);
      return (
        !mudBathOn(state, opponent.side) &&
        ball.vx * towardNetOf(p) > 0 &&
        onSide(state, opponent.side, landingX) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.mudBath)
      );
    }
    case 'fetch': {
      // Arm when the ball will come down on its side: its next touch is the catch.
      const { radius } = physicsOf(p.character);
      const landingX = predictLandingX(state, floorYOf(state, p.side) - 2 * radius - 10);
      return (
        !fetchOf(state, p.side) &&
        onSide(state, p.side, landingX) &&
        nextChance(brain, SKILL_CHANCE_PER_FRAME.fetch)
      );
    }
  }
}

/**
 * A CPU Dog with the ball in its mouth: usually runs in to the net, jumps (higher, carrying) and
 * spikes (`fetchSpikeInput`); otherwise, or when it can't make it in time, trots to the back
 * court and spits at the open part of the opponent's court (deep past an opponent at the net, a
 * dink in front of one at the back), always before the carry runs out.
 */
function fetchCarryInput(
  state: SimState,
  p: PlayerState,
  framesLeft: number,
  brain: CpuBrain,
): InputFrame {
  brain.fetchGoesForSpike ??= nextChance(brain, FETCH_SPIKE_CHANCE);
  if (brain.fetchGoesForSpike) {
    const spike = fetchSpikeInput(state, p, framesLeft, brain);
    if (spike !== null) return spike;
    brain.fetchGoesForSpike = false;
  }
  const dir = towardNetOf(p);
  const netX = state.net.x;
  const opponent = state.players[p.side === 0 ? 1 : 0];
  const opponentDepth =
    Math.abs(opponent.x - netX) / (opponent.side === 1 ? WORLD_WIDTH - netX : netX);
  const aimX = opponentDepth < 0.5 ? dir : dir === 1 ? -1 : 1;
  const spotX =
    p.side === 0 ? netX * (1 - FETCH_SPOT_SHARE) : netX + (WORLD_WIDTH - netX) * FETCH_SPOT_SHARE;
  const isAtSpot = Math.abs(spotX - p.x) <= FETCH_SPOT_REACH_PX;
  const spits =
    framesLeft <= FETCH_SPIT_LATEST_FRAMES || (isAtSpot && nextChance(brain, FETCH_SPIT_CHANCE));
  // The aim is read from the held direction itself, so a Tiger's panic doesn't flip it.
  const moveX = spits ? aimX : unpanicked(state, p.side, brain, isAtSpot ? 0 : sign(spotX - p.x));
  return toInputFrame(p, { moveX, up: false, down: false, hitPressed: spits, skillPressed: false });
}

/**
 * A carrying CPU Dog going for the spike: runs to the net, jumps about half a rise away from it
 * and, from near the top, takes a powered shot (`chooseFetchShot`). `null` when the plan fails:
 * not enough carry left to get up there.
 */
function fetchSpikeInput(
  state: SimState,
  p: PlayerState,
  framesLeft: number,
  brain: CpuBrain,
): InputFrame | null {
  const dir = towardNetOf(p);
  const { runSpeed, jumpVelocity } = physicsOf(p.character);
  const range = feetRangeX(state, p);
  const spotX = dir === 1 ? range.max : range.min;
  const runFrames = Math.abs(spotX - p.x) / runSpeed;
  const riseFrames = (-jumpVelocity * jumpScaleOf(state, p.side)) / PLAYER_GRAVITY;
  const moveX = unpanicked(state, p.side, brain, sign(spotX - p.x));
  if (p.isAirborne) {
    const shot = p.vy > -FETCH_SPIKE_MAX_RISE ? chooseFetchShot(state, p) : null;
    // The aim is read from the held direction itself, so a Tiger's panic doesn't flip it.
    if (shot) {
      return toInputFrame(p, {
        moveX: shot.x,
        up: false,
        down: shot.down,
        hitPressed: true,
        skillPressed: false,
      });
    }
    return toInputFrame(p, {
      moveX,
      up: false,
      down: false,
      hitPressed: false,
      skillPressed: false,
    });
  }
  // On the ground (again, if it came down without a shot): only while there's time to go up.
  if (Math.max(0, runFrames - riseFrames * FETCH_JUMP_LEAD_SHARE) + riseFrames >= framesLeft) {
    return null;
  }
  const jumps = runFrames <= riseFrames * FETCH_JUMP_LEAD_SHARE;
  return toInputFrame(p, { moveX, up: jumps, down: false, hitPressed: false, skillPressed: false });
}

/** A carrying Dog's powered shots in the air, steepest first. */
const fetchShotsOf = (dir: -1 | 1): readonly SpikeAim[] => [
  { x: dir === 1 ? -1 : 1, up: false, down: true },
  { x: 0, up: false, down: true },
  { x: dir, up: false, down: true },
  { x: dir, up: false, down: false },
];

/**
 * The powered shot a carrying CPU Dog in the air takes now, if any: the first that lands in out
 * of the receiver's reach, or, when none will land in from a frame later (it's falling out of
 * its window), the one landing furthest out of reach.
 */
function chooseFetchShot(state: SimState, p: PlayerState): SpikeAim | null {
  const opponent = state.players[p.side === 0 ? 1 : 0];
  const { radius, runSpeed } = physicsOf(opponent.character);
  const shots = fetchShotsOf(towardNetOf(p));
  // The ball leaves from where the mouth is after this frame's move, falling with the Dog.
  const fromY = state.ball.y + p.vy + PLAYER_GRAVITY;
  let best: SpikeAim | null = null;
  let bestMargin = -Infinity;
  for (const shot of shots) {
    const landing = fetchShotLandingOf(state, p, shot, fromY);
    if (!landing) continue;
    const margin =
      Math.abs(landing.x - opponent.x) -
      (radius + BALL_RADIUS + runSpeed * landing.frames * FETCH_RECEIVER_RUN_SHARE);
    if (margin > 0) return shot;
    if (margin > bestMargin) {
      bestMargin = margin;
      best = shot;
    }
  }
  const laterY = fromY + p.vy + 2 * PLAYER_GRAVITY;
  const hasLater = shots.some((shot) => fetchShotLandingOf(state, p, shot, laterY) !== null);
  return hasLater ? null : best;
}

/**
 * Where and when a carrying Dog's powered `shot` from the ball's x at height `fromY` lands, if
 * it clears the net and lands in the opponent's court before the back wall. Plow, Mountain and
 * fences aren't allowed for.
 */
function fetchShotLandingOf(
  state: SimState,
  p: PlayerState,
  shot: SpikeAim,
  fromY: number,
): { x: number; frames: number } | null {
  const dir = towardNetOf(p);
  const v = fetchShotVelocity(p, shot);
  const netTopY = netTopYOf(state) - FETCH_SPIKE_NET_MARGIN_PX;
  const floorY = floorYOf(state, p.side === 0 ? 1 : 0);
  let x = state.ball.x;
  let y = fromY;
  let vy = v.vy;
  let isPastNet = false;
  for (let frame = 0; frame < FETCH_SPIKE_FORECAST_FRAMES; frame++) {
    vy += BALL_GRAVITY;
    x += v.vx;
    y += vy;
    const u = (x - state.net.x) * dir;
    if (u > NET_HALF_WIDTH + BALL_RADIUS) isPastNet = true;
    else if (u > -(NET_HALF_WIDTH + BALL_RADIUS) && y + BALL_RADIUS > netTopY) return null;
    if (x < BALL_RADIUS || x > WORLD_WIDTH - BALL_RADIUS) return null;
    if (y + BALL_RADIUS >= floorY) return isPastNet ? { x, frames: frame + 1 } : null;
  }
  return null;
}

/**
 * The match as this CPU sees it. After an opponent Rat's split it guesses once which ball is
 * real; if it guessed the fake, it plays that ball until it pops.
 */
function perceivedState(state: SimState, side: Side, brain: CpuBrain): SimState {
  const fake = decoyBallsOf(state).find((d) => d.owner !== side);
  if (!fake) {
    brain.chasesDecoy = null;
    return state;
  }
  brain.chasesDecoy ??= nextChance(brain, CHASES_DECOY_CHANCE);
  if (!brain.chasesDecoy) return state;
  const { x, y, vx, vy, isPowered } = fake;
  return { ...state, ball: { x, y, vx, vy, isPowered } };
}

/**
 * The CPU's buttons for `side` this frame (port of the prototype CPU). Deterministic: depends
 * only on `state` and `brain`, and advances only the brain's own RNG.
 */
export function cpuInput(actual: SimState, side: Side, brain: CpuBrain): InputFrame {
  const carry = fetchCarryOf(actual, side);
  if (carry) return fetchCarryInput(actual, actual.players[side], carry.framesLeft, brain);
  brain.fetchGoesForSpike = null;
  const state = perceivedState(actual, side, brain);
  const self = state.players[side];
  const ball = state.ball;
  const phase = state.phase;
  const { radius, power } = physicsOf(self.character);
  // With a Monkey's tower up, it plays the ball with the top clone: walks the tower under the
  // ball and spikes from up there.
  const top = topCloneOf(state, side);
  const p = top ?? self;
  const standY = top ? top.y : floorYOf(state, side);
  const landingX = predictLandingX(state, standY - 2 * radius - 10);

  // The prototype re-rolls after every touch and at every new round.
  const touchedLastFrame = state.players.some((q) => q.hitCooldownFrames === HIT_COOLDOWN_FRAMES);
  const roundJustStarted = phase.kind === 'serve' && phase.framesLeft === SERVE_FRAMES;
  if (touchedLastFrame || roundJustStarted) reroll(brain);

  const dir = towardNetOf(p);
  const opponent = state.players[side === 0 ? 1 : 0];
  const netX = state.net.x;
  const courtMin = side === 1 ? netX + NET_HALF_WIDTH : 0;
  const courtMax = side === 1 ? WORLD_WIDTH : netX - NET_HALF_WIDTH;

  let moveX: -1 | 0 | 1 = 0;
  let up = false;
  let down = false;
  let hitPressed = false;

  // Stand where the bump will send the ball away from the opponent.
  let targetX = (courtMin + courtMax) / 2 + dir * -20;
  if (phase.kind === 'play' || phase.kind === 'serve') {
    if (onSide(state, side, landingX)) {
      const oppMin = side === 1 ? 0 : netX;
      const oppMax = side === 1 ? netX : WORLD_WIDTH;
      const opponentAt = (opponent.x - oppMin) / (oppMax - oppMin);
      const sendTo =
        oppMin + (oppMax - oppMin) * (opponentAt < 0.5 ? 0.8 : 0.18) + brain.aimOffsetX;
      let dx = (((sendTo - landingX) / 62) * radius) / (16 * power);
      dx = sign(dx || dir) * Math.max(4, Math.min(0.7 * radius, Math.abs(dx)));
      targetX = landingX - dx;
    }
  }
  const edge = radius * PLAYER_EDGE_MARGIN;
  targetX = clearOfFence(state, self, clamp(targetX, courtMin + edge, courtMax - edge));
  if (Math.abs(targetX - p.x) > MOVE_DEADZONE) moveX = sign(targetX - p.x);

  let skillPressed = false;
  if (phase.kind === 'play') {
    // A perched Rooster plays the ball on both sides of the net, and always goes for the spike.
    const perched = isPerched(state, side);
    const ballInReach = perched || top !== undefined || onSide(state, side, ball.x);
    // Under Moon Leap jumps go higher: plan with the real jump, or it jumps over the ball.
    const jumpScale = jumpScaleOf(state, side);
    // In a Pig's mud the jump is a useless hop: it plays everything off the ground. A perched
    // Rooster stands above the mud (the post isn't muddy) and jumps as usual.
    const isMuddy = !perched && mudOn(state, side) !== undefined;
    if (isMuddy) {
      up = false;
    } else if (perched) {
      // On the post: jump for anything that would fly past within reach.
      up = !p.isAirborne && jumpWouldMeet(state, p, 1, true);
    } else if (
      !top &&
      !p.isAirborne &&
      brain.goesForSpike &&
      ballInReach &&
      Math.abs(p.x - netX) < SPIKE_MAX_DISTANCE_FROM_NET &&
      (jumpScale > 1 || ball.vy > -2) &&
      jumpWouldMeet(state, p, jumpScale)
    ) {
      up = true;
    } else if (
      top &&
      !p.isAirborne &&
      hairCloneTowerOf(state, side)?.riseFramesLeft === 0 &&
      onSide(state, side, ball.x) &&
      ball.y < p.y - 2 * radius &&
      Math.abs(p.x - netX) < SPIKE_MAX_DISTANCE_FROM_NET &&
      jumpWouldMeet(state, p, jumpScale)
    ) {
      // The whole tower jumps for a ball passing above the standing top clone.
      up = true;
    } else if (shouldHurdle(state, self, moveX, targetX)) {
      // A Horse's fence in the way: jump it (a Monkey jumps its whole tower).
      up = true;
    }
    const near = len(ball.x - p.x, ball.y - (p.y - radius)) < radius + SPIKE_REACH;
    // A perched Rooster spikes standing on the post too, and so does a Monkey tower's top clone.
    const canSpike = (p.isAirborne && !isMuddy) || perched || top !== undefined;
    if (canSpike && p.spikeFrames === 0 && ballInReach && near) {
      // Only spike if some aim actually clears the net and lands in.
      const chosen = pickSpikeAim(state, p, brain);
      if (chosen) {
        hitPressed = true;
        brain.spikeAim = chosen;
      }
    }
    if (canSpike && p.spikeFrames > 0 && brain.spikeAim) {
      moveX = brain.spikeAim.x;
      down = brain.spikeAim.down;
      up = brain.spikeAim.up;
    }
    skillPressed = wantsSkill(state, self, brain);
  }
  moveX = unpanicked(state, side, brain, moveX);

  return toInputFrame(self, { moveX, up, down, hitPressed, skillPressed });
}

/**
 * Where to push the stick to go `moveX` under a Tiger's roar: the wrong way at first, then,
 * once it has worked out the swap, the other way.
 */
function unpanicked(state: SimState, side: Side, brain: CpuBrain, moveX: -1 | 0 | 1): -1 | 0 | 1 {
  if (!panicOn(state, side)) {
    brain.panicConfusedFrames = null;
    return moveX;
  }
  brain.panicConfusedFrames ??= PANIC_CONFUSED_FRAMES;
  if (brain.panicConfusedFrames > 0) {
    brain.panicConfusedFrames -= 1;
    return moveX;
  }
  return moveX === 0 ? 0 : moveX === 1 ? -1 : 1;
}

/**
 * Turns decisions into held buttons. A press needs the button released the frame before,
 * because the sim derives presses from `prevInput`.
 */
function toInputFrame(
  p: PlayerState,
  d: { moveX: -1 | 0 | 1; up: boolean; down: boolean; hitPressed: boolean; skillPressed: boolean },
): InputFrame {
  let input = NO_INPUT;
  if (d.moveX < 0) input |= Button.Left;
  if (d.moveX > 0) input |= Button.Right;
  if (d.up) input |= Button.Up;
  if (d.down) input |= Button.Down;
  if (d.hitPressed && !isHeld(p.prevInput, Button.Hit)) input |= Button.Hit;
  if (d.skillPressed && !isHeld(p.prevInput, Button.Skill)) input |= Button.Skill;
  return input;
}
