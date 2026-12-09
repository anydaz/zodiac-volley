import { describe, expect, it } from 'vitest';

import { CHARACTER_IDS, CHARACTERS, type CharacterId } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { cloneState } from '../clone.ts';
import {
  BALL_RADIUS,
  GROUND_Y,
  NET_HALF_WIDTH,
  PLAYER_GRAVITY,
  POINT_FRAMES,
  WORLD_WIDTH,
} from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { hashState } from '../hash.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { step } from '../step.ts';
import { hitboxCentreY } from '../systems/ball-physics.ts';
import { feetRangeX, floorYOf, netTopYOf } from '../systems/court.ts';
import { isSkillArmed } from '../systems/effects.ts';
import type { Intent } from '../systems/intent.ts';
import { spikeVelocity } from '../systems/spike.ts';
import { liveMatch } from '../test-support.ts';
import { len } from '../math.ts';
import { secToFrames } from '../time.ts';
import type { BallState, PlayerState, Side, SimState } from '../types.ts';
import { cooldownFramesOf, fireSkill } from './activation.ts';
import { decoyBallsOf } from './decoy-split.ts';
import { fetchCarryOf, fetchOf } from './fetch.ts';
import { perchOf } from './roosters-perch.ts';
import { fenceBoxOn } from './show-jump.ts';

const dogSkill = CHARACTERS.dog.skill;
if (dogSkill.id !== 'fetch') throw new Error('the Dog should have Fetch!');
const spec = dogSkill;
const CARRY_FRAMES = secToFrames(spec.carrySec);
const R = physicsOf('dog').radius;
/** The carried ball stays at least this far (px) from the net's centre line: on the Dog's side. */
const MIN_NET_GAP = NET_HALF_WIDTH + BALL_RADIUS;

const other = (side: Side): Side => (side === 0 ? 1 : 0);
/** 1 when `side` hits toward +x (the left player), -1 for the right one. */
const dirOf = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);
const toward = (side: Side): Button => (side === 0 ? Button.Right : Button.Left);
const away = (side: Side): Button => (side === 0 ? Button.Left : Button.Right);

type Aim = 'forward' | 'none' | 'back';
/** The solved spits on hit: forward is a powered (aimed) shot. */
const SOLVED_AIMS: readonly Aim[] = ['none', 'back'];
const aimButtons = (side: Side, aim: Aim): Button[] =>
  aim === 'forward' ? [toward(side)] : aim === 'back' ? [away(side)] : [];

type Run = { state: SimState; events: SimEvent[]; states: SimState[] };
/** Per-frame inputs for the Dog and its rival, `i` counting from 0. */
type Inputs = (i: number) => { dog?: InputFrame; rival?: InputFrame };

/** High above the Dog's back court, out of reach: keeps a rally going without a touch. */
const parkedFor = (side: Side): BallState => ({
  x: side === 0 ? 60 : WORLD_WIDTH - 60,
  y: 30,
  vx: 0,
  vy: 0,
  isPowered: false,
});

/**
 * Steps `frames` frames (or until `until` holds). `park` re-places the ball out of reach before
 * every frame, so nobody touches it.
 */
function run(
  start: SimState,
  dogSide: Side,
  frames: number,
  inputs: Inputs = () => ({}),
  opts: { park?: boolean; until?: (r: Run) => boolean } = {},
): Run {
  const r: Run = { state: start, events: [], states: [] };
  for (let i = 0; i < frames && !opts.until?.(r); i++) {
    if (opts.park) r.state.ball = parkedFor(dogSide);
    const { dog = NO_INPUT, rival = NO_INPUT } = inputs(i);
    const frame: [InputFrame, InputFrame] = dogSide === 0 ? [dog, rival] : [rival, dog];
    const result = step(r.state, frame);
    r.state = result.state;
    r.events.push(...result.events);
    r.states.push(r.state);
  }
  return r;
}

const eventsOf = <T extends SimEvent['type']>(r: Run, type: T): Extract<SimEvent, { type: T }>[] =>
  r.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** A live match with a charged Dog on `side` against `rival`, the ball parked. */
function dogMatch(rival: CharacterId = 'ox', side: Side = 0): SimState {
  const state = side === 0 ? liveMatch('dog', rival) : liveMatch(rival, 'dog');
  state.players[side].skillCooldownFrames = 0;
  state.ball = parkedFor(side);
  return state;
}

/** Arms Fetch! with a real Skill press. */
function armed(rival: CharacterId = 'ox', side: Side = 0): SimState {
  const r = run(dogMatch(rival, side), side, 1, () => ({ dog: inputOf(Button.Skill) }), {
    park: true,
  });
  expect(fetchOf(r.state, side)?.stage).toBe('armed');
  return r.state;
}

/** A ball just above `p`'s hitbox, about to drop into it this frame. */
const ballOnto = (p: PlayerState): BallState => ({
  x: p.x,
  y: hitboxCentreY(p) - physicsOf(p.character).radius - BALL_RADIUS + 8,
  vx: 0,
  vy: 0,
  isPowered: false,
});

/** Drops the ball onto the armed Dog: it catches it this frame. */
function catchNow(state: SimState, side: Side): Run {
  state.ball = ballOnto(state.players[side]);
  const r = run(state, side, 1);
  expect(eventsOf(r, 'fetchCatch')).toHaveLength(1);
  return r;
}

/** A Dog on `side` carrying the ball, just caught. */
const carrying = (rival: CharacterId = 'ox', side: Side = 0): SimState =>
  catchNow(armed(rival, side), side).state;

/** Where the ball should be for a carrying Dog `p` when nothing (net, fence) is in the way. */
const freeMouthOf = (p: PlayerState) => ({
  x: p.x + dirOf(p.side) * R,
  y: p.y - R * 1.4,
});

/** The rival can't touch anything for a long while, so a spit flies on its own. */
function benchRival(state: SimState, dogSide: Side): void {
  state.players[other(dogSide)].hitCooldownFrames = 100_000;
}

/** Runs a flying spit until it lands (a point), with nobody pressing anything. */
const flyToLanding = (state: SimState, side: Side): Run =>
  run(state, side, 400, () => ({}), { until: (r) => r.state.phase.kind !== 'play' });

/** Lowest y the ball reaches (its peak) over a run. */
const peakOf = (r: Run): number => Math.min(...r.states.map((s) => s.ball.y));

describe('Fetch!: arm and catch', () => {
  for (const side of [0, 1] as const) {
    it(`arms, catches on its own side and stops the ball (Dog on side ${side})`, () => {
      const state = armed('ox', side);
      expect(isSkillArmed(state, side)).toBe(true);
      expect(state.players[side].skillCooldownFrames).toBe(cooldownFramesOf(spec));

      state.ball = { ...ballOnto(state.players[side]), vx: 3, vy: 4 };
      const r = run(state, side, 1);
      expect(eventsOf(r, 'fetchCatch')).toEqual([expect.objectContaining({ side })]);
      expect(eventsOf(r, 'bump')).toEqual([]);
      expect(fetchCarryOf(r.state, side)?.framesLeft).toBe(CARRY_FRAMES);
      expect(CARRY_FRAMES).toBe(90);
      expect(isSkillArmed(r.state, side)).toBe(false);
      expect(r.state.ball.vx).toBe(0);
      expect(r.state.ball.vy).toBe(0);
    });
  }

  it('catches once per cast: after the spit, the next touch is a normal bump', () => {
    const state = carrying();
    const spat = run(state, 0, 1, () => ({ dog: inputOf(Button.Hit) }));
    expect(eventsOf(spat, 'fetchSpit')).toHaveLength(1);
    expect(fetchOf(spat.state, 0)).toBeUndefined();

    // Later the ball comes down on the Dog again.
    const later = run(spat.state, 0, 30, () => ({}), { park: true }).state;
    later.ball = ballOnto(later.players[0]);
    const r = run(later, 0, 1);
    expect(eventsOf(r, 'bump')).toEqual([expect.objectContaining({ side: 0 })]);
    expect(eventsOf(r, 'fetchCatch')).toEqual([]);
    expect(fetchOf(r.state, 0)).toBeUndefined();
  });

  it('does not catch a ball over the net: a normal touch, and it stays armed', () => {
    const state = armed();
    const dog = state.players[0];
    // At the net in the air, the ball just past the net's centre line, above the tape.
    dog.x = feetRangeX(state, dog).max;
    dog.y = 300;
    dog.vy = 0;
    dog.isAirborne = true;
    state.ball = { x: state.net.x + 1, y: 250, vx: 0, vy: 0, isPowered: false };
    const r = run(state, 0, 1);
    expect(eventsOf(r, 'bump')).toEqual([expect.objectContaining({ side: 0 })]);
    expect(eventsOf(r, 'fetchCatch')).toEqual([]);
    expect(fetchOf(r.state, 0)?.stage).toBe('armed');
    expect(isSkillArmed(r.state, 0)).toBe(true);
  });
});

describe('Fetch!: carrying', () => {
  for (const side of [0, 1] as const) {
    it(`keeps the ball in its mouth as it runs and jumps (Dog on side ${side})`, () => {
      const state = carrying('ox', side);
      // Back toward its wall, then a jump.
      const r = run(state, side, 40, (i) => ({
        dog: i < 20 ? inputOf(away(side)) : inputOf(Button.Up),
      }));
      for (const s of r.states) {
        const mouth = freeMouthOf(s.players[side]);
        expect(s.ball.x).toBeCloseTo(mouth.x, 9);
        expect(s.ball.y).toBeCloseTo(mouth.y, 9);
        expect(s.ball.vx).toBe(0);
        expect(s.ball.vy).toBe(0);
      }
      const xs = r.states.map((s) => s.ball.x);
      expect(Math.abs((xs.at(-1) ?? 0) - state.ball.x)).toBeGreaterThan(60);
      expect(r.states.some((s) => s.players[side].isAirborne)).toBe(true);
      expect(Math.min(...r.states.map((s) => s.ball.y))).toBeLessThan(state.ball.y - 80);
    });

    it(`can't carry it over the net (Dog on side ${side})`, () => {
      const state = carrying('ox', side);
      // Runs at the net, jumping, for most of the carry.
      const r = run(state, side, CARRY_FRAMES - 1, () => ({
        dog: inputOf(toward(side), Button.Up),
      }));
      for (const s of r.states) {
        expect((s.net.x - s.ball.x) * dirOf(side)).toBeGreaterThanOrEqual(MIN_NET_GAP - 1e-9);
      }
      expect(fetchCarryOf(r.state, side)).toBeDefined();
    });

    it(`catching right at the net, it stays there, the ball on its side (Dog on side ${side})`, () => {
      const state = armed('ox', side);
      const dog = state.players[side];
      const netFeetX = feetRangeX(state, dog)[side === 0 ? 'max' : 'min'];
      dog.x = netFeetX;
      const caught = catchNow(state, side);
      const r = run(caught.state, side, 20);
      expect(r.state.players[side].x).toBeCloseTo(netFeetX, 9);
      expect(r.state.ball.x).toBeCloseTo(r.state.net.x - dirOf(side) * MIN_NET_GAP, 9);
    });
  }

  it("can't dive: direction + hit or down + hit spits instead", () => {
    for (const buttons of [
      [Button.Left, Button.Hit],
      [Button.Down, Button.Hit],
    ]) {
      const state = carrying();
      const r = run(state, 0, 10, (i) => ({ dog: i === 0 ? inputOf(...buttons) : NO_INPUT }));
      expect(eventsOf(r, 'dive')).toEqual([]);
      expect(r.states.every((s) => s.players[0].dive === null)).toBe(true);
      expect(eventsOf(r, 'fetchSpit')).toHaveLength(1);
    }
  });

  it('nobody else touches the carried ball, even a perched Rooster that reaches it', () => {
    // The Rooster on the net post, the Dog jumping at the net with the ball in its mouth just
    // inside the Rooster's reach.
    let state = carrying('rooster');
    fireSkill(state, 1);
    state = run(state, 0, 60, () => ({}), {
      until: (r) => perchOf(r.state, 1)?.stage === 'perched',
    }).state;
    // The carry would run out while the Rooster flaps up: put it back to full.
    const carry = fetchCarryOf(state, 0);
    if (!carry) throw new Error('the Dog should still carry the ball');
    carry.framesLeft = CARRY_FRAMES;
    expect(perchOf(state, 1)?.stage).toBe('perched');
    const rooster = state.players[1];
    rooster.hitCooldownFrames = 0;
    const roosterCentre = { x: state.net.x, y: netTopYOf(state) - physicsOf('rooster').radius };
    const spot = { x: state.net.x - MIN_NET_GAP, y: roosterCentre.y };
    expect(len(spot.x - roosterCentre.x, spot.y - roosterCentre.y)).toBeLessThan(
      physicsOf('rooster').radius + BALL_RADIUS,
    );
    // Feet where the mouth lands on `spot` after one frame of falling from rest.
    const dog = state.players[0];
    dog.x = spot.x - R;
    dog.y = spot.y + R * 1.4 - 0.75;
    dog.vy = 0;
    dog.isAirborne = true;

    // Control: the same ball, free, is the Rooster's.
    const free = cloneState(state);
    free.effects = free.effects.filter((e) => e.kind !== 'fetch');
    free.players[0].hitCooldownFrames = 100;
    free.ball = { x: spot.x, y: spot.y, vx: 0, vy: -0.42, isPowered: false };
    const control = run(free, 0, 1);
    expect(control.events.filter((e) => e.type === 'bump' || e.type === 'spike')).toEqual([
      expect.objectContaining({ side: 1 }),
    ]);

    const r = run(state, 0, 1);
    expect(r.state.ball.x).toBeCloseTo(spot.x, 6);
    expect(r.state.ball.y).toBeCloseTo(spot.y, 6);
    expect(r.events.filter((e) => e.type === 'bump' || e.type === 'spike')).toEqual([]);
    expect(r.state.ball.vx).toBe(0);
    expect(r.state.ball.vy).toBe(0);
    expect(r.state.players[1].hitCooldownFrames).toBe(0);
  });
});

describe('Fetch!: the spit', () => {
  it('spits by itself on frame 90 of the carry, with the held direction, and is gone', () => {
    const caught = catchNow(armed(), 0);
    const catchFrame = eventsOf(caught, 'fetchCatch')[0]?.frame ?? -1;
    const r = run(caught.state, 0, CARRY_FRAMES + 5, () => ({ dog: inputOf(Button.Right) }));
    const spits = eventsOf(r, 'fetchSpit');
    expect(spits).toEqual([expect.objectContaining({ side: 0, aim: 1 })]);
    expect((spits[0]?.frame ?? 0) - catchFrame).toBe(CARRY_FRAMES);
    // Carried right up to the spit frame, then gone.
    expect(fetchCarryOf(r.states[CARRY_FRAMES - 2] as SimState, 0)?.framesLeft).toBe(1);
    expect(fetchOf(r.states[CARRY_FRAMES - 1] as SimState, 0)).toBeUndefined();
    expect(r.states[CARRY_FRAMES]?.ball.vx).toBeGreaterThan(0);
  });

  it('spits with the direction held at that moment: none, and back', () => {
    for (const [aim, value] of [
      ['none', 0],
      ['back', -1],
    ] as const) {
      const r = run(carrying(), 0, CARRY_FRAMES, (i) => ({
        dog: i === CARRY_FRAMES - 1 ? inputOf(...aimButtons(0, aim)) : NO_INPUT,
      }));
      expect(eventsOf(r, 'fetchSpit')).toEqual([expect.objectContaining({ aim: value })]);
    }
  });

  it('spits at once on hit, at any time in the carry', () => {
    for (const at of [0, 1, 44, CARRY_FRAMES - 2]) {
      const state = carrying();
      const start = state.frame;
      const r = run(state, 0, at + 1, (i) => ({ dog: i === at ? inputOf(Button.Hit) : NO_INPUT }));
      const spits = eventsOf(r, 'fetchSpit');
      expect(spits).toHaveLength(1);
      expect(spits[0]?.frame).toBe(start + at);
      expect(fetchOf(r.state, 0)).toBeUndefined();
    }
  });

  for (const side of [0, 1] as const) {
    it(`none lobs high to mid-court, back dinks short (Dog on side ${side})`, () => {
      const land: Record<Aim, number> = { forward: 0, none: 0, back: 0 };
      const peak: Record<Aim, number> = { forward: 0, none: 0, back: 0 };
      for (const aim of SOLVED_AIMS) {
        const state = carrying('ox', side);
        benchRival(state, side);
        const spat = run(state, side, 1, () => ({
          dog: inputOf(Button.Hit, ...aimButtons(side, aim)),
        }));
        const r = flyToLanding(spat.state, side);
        expect(eventsOf(r, 'point')).toEqual([expect.objectContaining({ scorer: side })]);
        // Distance past the net into the opponent's court.
        land[aim] = (r.state.ball.x - r.state.net.x) * dirOf(side);
        peak[aim] = peakOf(r);
      }
      const half = WORLD_WIDTH / 2;
      expect(land.none).toBeGreaterThan(half * 0.3);
      expect(land.none).toBeLessThan(half * 0.7);
      expect(land.back).toBeLessThan(land.none);
      expect(land.back).toBeLessThan(half * 0.4);
      expect(land.back).toBeGreaterThan(0);
      expect(peak.none).toBeLessThan(peak.back);
    });
  }
});

describe('Fetch!: every lob and dink clears the net', () => {
  type Setup = { rival: CharacterId; name: string; prepare: (s: SimState, dogSide: Side) => void };
  const SETUPS: readonly Setup[] = [
    { rival: 'ox', name: 'plain net', prepare: () => undefined },
    {
      rival: 'goat',
      name: "a Goat's Mountain, rising",
      prepare: (s, dogSide) => fireSkill(s, other(dogSide)),
    },
    {
      rival: 'goat',
      name: "a Goat's Mountain, fully up",
      prepare: (s, dogSide) => {
        fireSkill(s, other(dogSide));
        const mountain = s.effects.find((e) => e.kind === 'mountain');
        if (mountain?.kind === 'mountain') mountain.framesLeft -= mountain.rampFrames;
      },
    },
    {
      rival: 'ox',
      name: "an Ox's Plow, sliding",
      prepare: (s, dogSide) => fireSkill(s, other(dogSide)),
    },
    {
      rival: 'ox',
      name: "an Ox's Plow, settled",
      prepare: (s, dogSide) => {
        fireSkill(s, other(dogSide));
        const plow = s.effects.find((e) => e.kind === 'plow');
        if (plow?.kind === 'plow') s.net.x = plow.targetX;
      },
    },
  ];
  const XS = 7;

  for (const setup of SETUPS) {
    for (const side of [0, 1] as const) {
      it(`with ${setup.name} (Dog on side ${side})`, () => {
        const failures: string[] = [];
        let spits = 0;
        for (let xi = 0; xi < XS; xi++) {
          for (const height of [0, 110]) {
            for (const aim of SOLVED_AIMS) {
              const state = dogMatch(setup.rival, side);
              setup.prepare(state, side);
              fireSkill(state, side);
              benchRival(state, side);
              const dog = state.players[side];
              const range = feetRangeX(state, dog);
              dog.x = range.min + ((range.max - range.min) * xi) / (XS - 1);
              dog.y = floorYOf(state, side) - height;
              dog.isAirborne = height > 0;
              dog.vy = 0;
              const caught = catchNow(state, side);
              const spat = run(caught.state, side, 1, () => ({
                dog: inputOf(Button.Hit, ...aimButtons(side, aim)),
              }));
              if (eventsOf(spat, 'fetchSpit').length !== 1) {
                failures.push(`x${xi} h${height} ${aim}: no spit`);
                continue;
              }
              spits += 1;
              const r = flyToLanding(spat.state, side);
              const bounces = r.events.filter((e) => e.type === 'bounce' || e.type === 'fenceBonk');
              const landed = r.state.ball.x;
              const isOver = (landed - r.state.net.x) * dirOf(side) > 0;
              const scored = eventsOf(r, 'point')[0]?.scorer === side;
              if (bounces.length > 0 || !isOver || !scored) {
                failures.push(
                  `x=${caught.state.players[side].x.toFixed(0)} h${height} ${aim}: ` +
                    `${bounces.map((e) => JSON.stringify(e)).join(' ')} landed ${landed.toFixed(0)}`,
                );
              }
            }
          }
        }
        expect(failures).toEqual([]);
        expect(spits).toBe(XS * 2 * SOLVED_AIMS.length);
      });
    }
  }
});

describe('Fetch!: cooldown, Stone Gaze, the Rat, the rally', () => {
  it('holds the 20 s cooldown while armed and carrying, and starts it the frame after the spit', () => {
    const full = cooldownFramesOf(spec);
    expect(spec.cooldownSec).toBe(20);
    const waiting = run(armed(), 0, 60, () => ({}), { park: true });
    expect(waiting.states.every((s) => s.players[0].skillCooldownFrames === full)).toBe(true);

    const caught = catchNow(waiting.state, 0);
    const r = run(caught.state, 0, 40, (i) => ({ dog: i === 30 ? inputOf(Button.Hit) : NO_INPUT }));
    const spitAt = r.states.findIndex((s) => fetchOf(s, 0) === undefined);
    expect(eventsOf(r, 'fetchSpit')).toHaveLength(1);
    expect(spitAt).toBe(30);
    for (const s of r.states.slice(0, spitAt + 1))
      expect(s.players[0].skillCooldownFrames).toBe(full);
    expect(r.states[spitAt + 1]?.players[0].skillCooldownFrames).toBe(full - 1);
    expect(r.state.players[0].skillCooldownFrames).toBe(full - (r.states.length - 1 - spitAt));
  });

  it('a stoned Dog keeps the ball, hit does not spit, and the auto-spit still fires', () => {
    const state = carrying('snake');
    state.players[1].skillCooldownFrames = 0;
    const gazeAt = 70;
    const r = run(state, 0, CARRY_FRAMES + 5, (i) => ({
      dog: i === gazeAt + 3 ? inputOf(Button.Hit) : NO_INPUT,
      rival: i === gazeAt ? inputOf(Button.Skill) : NO_INPUT,
    }));
    const stoned = r.states.slice(gazeAt, CARRY_FRAMES - 1);
    expect(stoned.every((s) => s.players[0].stoneFrames > 0)).toBe(true);
    for (const [i, s] of stoned.entries()) {
      expect(fetchCarryOf(s, 0)?.framesLeft).toBe(CARRY_FRAMES - 1 - (gazeAt + i));
      const mouth = freeMouthOf(s.players[0]);
      expect(s.ball.x).toBeCloseTo(mouth.x, 9);
      expect(s.ball.y).toBeCloseTo(mouth.y, 9);
    }
    const spits = eventsOf(r, 'fetchSpit');
    expect(spits).toHaveLength(1);
    expect(spits[0]?.frame).toBe(state.frame + CARRY_FRAMES - 1);
    expect(r.states[CARRY_FRAMES - 1]?.players[0].stoneFrames).toBeGreaterThan(0);
    expect(fetchOf(r.state, 0)).toBeUndefined();
  });

  it("pops the Rat's fake ball and stays armed, then catches the real one", () => {
    const state = armed('rat');
    const dog = state.players[0];
    state.effects.push({ kind: 'decoyBall', owner: 1, ...ballOnto(dog) });
    const popped = run(state, 0, 1, () => ({}), { park: true });
    expect(eventsOf(popped, 'decoyPop')).toHaveLength(1);
    expect(decoyBallsOf(popped.state)).toEqual([]);
    expect(eventsOf(popped, 'fetchCatch')).toEqual([]);
    expect(fetchOf(popped.state, 0)?.stage).toBe('armed');

    const caught = catchNow(popped.state, 0);
    expect(fetchCarryOf(caught.state, 0)?.framesLeft).toBe(CARRY_FRAMES);
  });

  it('an armed Fetch! is gone after the rally ends', () => {
    const state = armed();
    // The ball drops in the opponent's court.
    state.ball = { x: 600, y: GROUND_Y - 60, vx: 0, vy: 5, isPowered: false };
    const r = run(state, 0, POINT_FRAMES + 30, () => ({}), {
      until: (x) => eventsOf(x, 'roundStart').length > 0,
    });
    expect(eventsOf(r, 'point')).toHaveLength(1);
    expect(eventsOf(r, 'roundStart')).toHaveLength(1);
    expect(fetchOf(r.state, 0)).toBeUndefined();
    expect(isSkillArmed(r.state, 0)).toBe(false);
  });

  it('a carry is gone after a reset, with the ball back to a normal serve', () => {
    const state = carrying();
    state.phase = { kind: 'point', framesLeft: 1, scorer: 1 };
    const r = run(state, 0, 1);
    expect(eventsOf(r, 'roundStart')).toHaveLength(1);
    expect(fetchOf(r.state, 0)).toBeUndefined();
    expect(r.state.phase.kind).toBe('serve');

    // And a match that ends mid-carry clears it too.
    const over = carrying();
    over.score = [0, over.config.winScore];
    over.phase = { kind: 'point', framesLeft: 1, scorer: 1 };
    expect(fetchOf(run(over, 0, 1).state, 0)).toBeUndefined();
  });
});

describe('Fetch!: rollback', () => {
  it('hashes the stage and the carry frames', () => {
    const arm = armed();
    const carry = carrying();
    const armOnly = cloneState(carry);
    armOnly.effects = armOnly.effects.map((e) =>
      e.kind === 'fetch' ? { kind: 'fetch', owner: e.owner, stage: 'armed' } : e,
    );
    expect(hashState(armOnly)).not.toBe(hashState(carry));
    const later = cloneState(carry);
    const c = fetchCarryOf(later, 0);
    if (c) c.framesLeft -= 1;
    expect(hashState(later)).not.toBe(hashState(carry));
    expect(hashState(cloneState(carry))).toBe(hashState(carry));
    expect(hashState(cloneState(arm))).toBe(hashState(arm));
  });

  it('replays a carry identically from a mid-carry snapshot', () => {
    const inputs: Inputs = (i) => ({
      dog:
        i < 15
          ? inputOf(Button.Left)
          : i < 25
            ? inputOf(Button.Up)
            : i === 40
              ? inputOf(Button.Hit, Button.Right)
              : NO_INPUT,
    });
    const mid = run(carrying(), 0, 20, (i) => ({
      dog: i % 7 === 0 ? inputOf(Button.Right) : NO_INPUT,
    })).state;
    expect(fetchCarryOf(mid, 0)).toBeDefined();
    const snapshot = cloneState(mid);
    const a = run(mid, 0, 80, inputs);
    const b = run(cloneState(snapshot), 0, 80, inputs);
    expect(eventsOf(a, 'fetchSpit')).toHaveLength(1);
    expect(b.states.map(hashState)).toEqual(a.states.map(hashState));
    expect(b.events).toEqual(a.events);
    expect(b.state).toEqual(a.state);
  });
});

// ---------------------------------------------------------------------------------------------
// ANDY-39: the aimed powered shots, the solved spits from anywhere, the carry jump and the net.
// ---------------------------------------------------------------------------------------------

/** A Dog on `side` carrying the ball with its feet at `x`, `height` px above its floor. */
function carryingAt(
  side: Side,
  x: number,
  height: number,
  rival: CharacterId = 'ox',
  prepare: (s: SimState) => void = () => undefined,
): SimState {
  const state = dogMatch(rival, side);
  prepare(state);
  fireSkill(state, side);
  benchRival(state, side);
  const dog = state.players[side];
  dog.x = x;
  dog.y = floorYOf(state, side) - height;
  dog.isAirborne = height > 0;
  dog.vy = 0;
  return catchNow(state, side).state;
}

/** Feet x right against the net for `side`'s Dog. */
const netFeetXOf = (state: SimState, side: Side): number =>
  feetRangeX(state, state.players[side])[side === 0 ? 'max' : 'min'];

/** A Tiger's normal spike velocity for a player at `p`'s side with `aim`. */
const tigerSpikeOf = (p: PlayerState, aim: Pick<Intent, 'x' | 'up' | 'down'>) =>
  spikeVelocity({ ...p, character: 'tiger' }, aim);

type ShotResult = { spat: Run; flight: Run; netHits: number; scorer: Side | undefined };

/** Presses `buttons` (with Hit) for one frame, then lets the ball fly until the point. */
function shoot(state: SimState, side: Side, buttons: Button[]): ShotResult {
  const spat = run(state, side, 1, () => ({ dog: inputOf(Button.Hit, ...buttons) }));
  expect(eventsOf(spat, 'fetchSpit')).toHaveLength(1);
  const flight = flyToLanding(spat.state, side);
  return {
    spat,
    flight,
    netHits: eventsOf(flight, 'bounce').filter((e) => e.surface === 'net').length,
    scorer: eventsOf(flight, 'point')[0]?.scorer,
  };
}

describe('Fetch!: the powered spike and drive', () => {
  type Shot = {
    name: string;
    height: number;
    buttons: (s: Side) => Button[];
    intent: (s: Side) => Pick<Intent, 'x' | 'up' | 'down'>;
  };
  const SHOTS: readonly Shot[] = [
    {
      name: 'spike (air, Down + toward)',
      height: 120,
      buttons: (s) => [Button.Down, toward(s)],
      intent: (s) => ({ x: dirOf(s), up: false, down: true }),
    },
    {
      name: 'drive (air, toward)',
      height: 120,
      buttons: (s) => [toward(s)],
      intent: (s) => ({ x: dirOf(s), up: false, down: false }),
    },
    {
      name: 'drive (ground, toward)',
      height: 0,
      buttons: (s) => [toward(s)],
      intent: (s) => ({ x: dirOf(s), up: false, down: false }),
    },
    {
      name: 'spike (air, Down alone)',
      height: 120,
      buttons: () => [Button.Down],
      intent: () => ({ x: 0, up: false, down: true }),
    },
    {
      name: 'spike (air, Down + away)',
      height: 120,
      buttons: (s) => [Button.Down, away(s)],
      intent: (s) => ({ x: dirOf(other(s)), up: false, down: true }),
    },
  ];

  for (const side of [0, 1] as const) {
    for (const shot of SHOTS) {
      it(`${shot.name} leaves at 1.5× a Tiger's spike, powered (Dog on side ${side})`, () => {
        const start = dogMatch('ox', side);
        const x = start.players[side].x;
        const state = carryingAt(side, x, shot.height);
        const spat = run(state, side, 1, () => ({
          dog: inputOf(Button.Hit, ...shot.buttons(side)),
        }));
        expect(eventsOf(spat, 'fetchSpit')).toHaveLength(1);
        expect(eventsOf(spat, 'spike')).toEqual([expect.objectContaining({ side })]);
        const ball = spat.state.ball;
        expect(ball.isPowered).toBe(true);
        const tiger = tigerSpikeOf(spat.state.players[side], shot.intent(side));
        expect(ball.vx).toBeCloseTo(tiger.vx * 1.5, 9);
        expect(ball.vy).toBeCloseTo(tiger.vy * 1.5, 9);
        expect(len(ball.vx, ball.vy)).toBeCloseTo(len(tiger.vx, tiger.vy) * 1.5, 9);
        expect(Math.sign(ball.vx)).toBe(dirOf(side));
        // Not capped at the Dog's own (weaker) spike.
        const own = spikeVelocity(spat.state.players[side], shot.intent(side));
        expect(len(ball.vx, ball.vy)).toBeGreaterThan(len(own.vx, own.vy) * 1.5);
      });
    }
  }

  it("the drive is exactly 1.5 × 17 × the Tiger's power sideways", () => {
    const r = run(carryingAt(0, 150, 120), 0, 1, () => ({
      dog: inputOf(Button.Hit, Button.Right),
    }));
    expect(r.state.ball.vx).toBeCloseTo(1.5 * 17 * physicsOf('tiger').power, 9);
    expect(r.state.ball.isPowered).toBe(true);
  });

  it('the lob, the dink and the auto-spit are not powered', () => {
    for (const buttons of [[], [Button.Left]] as Button[][]) {
      const r = run(carrying(), 0, 1, () => ({ dog: inputOf(Button.Hit, ...buttons) }));
      expect(r.state.ball.isPowered).toBe(false);
      expect(eventsOf(r, 'spike')).toEqual([]);
    }
    const auto = carrying();
    const c = fetchCarryOf(auto, 0);
    if (c) c.framesLeft = 1;
    const r = run(auto, 0, 1, () => ({ dog: inputOf(Button.Right) }));
    expect(eventsOf(r, 'fetchSpit')).toHaveLength(1);
    expect(r.state.ball.isPowered).toBe(false);
    expect(eventsOf(r, 'spike')).toEqual([]);
  });
});

describe('Fetch!: a badly aimed spike or drive can hit the net', () => {
  for (const side of [0, 1] as const) {
    it(`a ground drive from right at the net hits the net (Dog on side ${side})`, () => {
      const base = dogMatch('ox', side);
      const state = carryingAt(side, netFeetXOf(base, side), 0);
      const r = shoot(state, side, [toward(side)]);
      expect(r.spat.state.ball.isPowered).toBe(true);
      expect(r.netHits).toBeGreaterThan(0);
      expect(r.scorer).toBe(other(side));
    });

    it(`a flat drive from low at the net hits the net (Dog on side ${side})`, () => {
      const base = dogMatch('ox', side);
      const state = carryingAt(side, netFeetXOf(base, side), 30);
      const r = shoot(state, side, [toward(side)]);
      expect(r.netHits).toBeGreaterThan(0);
      expect(r.scorer).toBe(other(side));
    });

    it(`a low spike from mid-court hits the net or lands short, it isn't solved over (Dog on side ${side})`, () => {
      const base = dogMatch('ox', side);
      const range = feetRangeX(base, base.players[side]);
      const x = (range.min + range.max) / 2 + dirOf(side) * 60;
      const r = shoot(carryingAt(side, x, 20), side, [Button.Down, toward(side)]);
      expect(r.scorer).toBe(other(side));
    });

    it(`the lob from the same low spot at the net does clear (Dog on side ${side})`, () => {
      const base = dogMatch('ox', side);
      const r = shoot(carryingAt(side, netFeetXOf(base, side), 30), side, []);
      expect(r.netHits).toBe(0);
      expect(r.scorer).toBe(side);
    });
  }
});

describe('Fetch!: the lob, the dink and the auto-spit always clear', () => {
  type Mode = { name: string; auto: boolean; buttons: (s: Side) => Button[] };
  const MODES: readonly Mode[] = [
    { name: 'lob', auto: false, buttons: () => [] },
    { name: 'dink', auto: false, buttons: (s) => [away(s)] },
    { name: 'auto-spit, none', auto: true, buttons: () => [] },
    { name: 'auto-spit, away', auto: true, buttons: (s) => [away(s)] },
    { name: 'auto-spit, toward', auto: true, buttons: (s) => [toward(s)] },
    { name: 'auto-spit, Down + toward', auto: true, buttons: (s) => [Button.Down, toward(s)] },
  ];
  const XS = 9;
  const HEIGHTS = [0, 40, 110, 200];

  for (const side of [0, 1] as const) {
    for (const mode of MODES) {
      it(`${mode.name} from anywhere, right at the net included (Dog on side ${side})`, () => {
        const failures: string[] = [];
        for (let xi = 0; xi < XS; xi++) {
          for (const height of HEIGHTS) {
            const base = dogMatch('ox', side);
            const range = feetRangeX(base, base.players[side]);
            // xi = XS - 1 is right against the net.
            const t = xi / (XS - 1);
            const x =
              side === 0
                ? range.min + (range.max - range.min) * t
                : range.max - (range.max - range.min) * t;
            const state = carryingAt(side, x, height);
            let spat: Run;
            if (mode.auto) {
              const c = fetchCarryOf(state, side);
              if (c) c.framesLeft = 1;
              spat = run(state, side, 1, () => ({ dog: inputOf(...mode.buttons(side)) }));
            } else {
              spat = run(state, side, 1, () => ({
                dog: inputOf(Button.Hit, ...mode.buttons(side)),
              }));
            }
            const label = `x=${x.toFixed(0)} h${height}`;
            if (eventsOf(spat, 'fetchSpit').length !== 1) {
              failures.push(`${label}: no spit`);
              continue;
            }
            if (spat.state.ball.isPowered) failures.push(`${label}: powered`);
            const r = flyToLanding(spat.state, side);
            const touches = r.events.filter(
              (e) =>
                e.type === 'bounce' ||
                e.type === 'fenceBonk' ||
                e.type === 'bump' ||
                e.type === 'spike',
            );
            const isOver = (r.state.ball.x - r.state.net.x) * dirOf(side) > 0;
            if (touches.length > 0 || !isOver || eventsOf(r, 'point')[0]?.scorer !== side) {
              failures.push(
                `${label}: ${touches.map((e) => JSON.stringify(e)).join(' ')} landed ${r.state.ball.x.toFixed(0)}`,
              );
            }
          }
        }
        expect(failures).toEqual([]);
      });
    }
  }
});

describe('Fetch!: the carry jump', () => {
  /** Peak height (px above the floor) of `side`'s jump from standing, pressing Up once. */
  function jumpPeak(state: SimState, side: Side, dogSide: Side): number {
    const floor = floorYOf(state, side);
    const p = state.players[side];
    expect(p.isAirborne).toBe(false);
    const press = (i: number): InputFrame => (i === 0 ? inputOf(Button.Up) : NO_INPUT);
    const r = run(
      state,
      dogSide,
      80,
      (i) => (side === dogSide ? { dog: press(i) } : { rival: press(i) }),
      {
        park: true,
        until: (x) => x.states.length > 1 && !x.state.players[side].isAirborne,
      },
    );
    return floor - Math.min(...r.states.map((s) => s.players[side].y));
  }

  /** The peak a jump at `vy0` reaches under the sim's per-frame player physics. */
  function physicsPeak(vy0: number): number {
    let vy = vy0;
    let y = 0;
    let top = 0;
    while (vy < 0 || y < 0) {
      vy += PLAYER_GRAVITY;
      y += vy;
      top = Math.min(top, y);
      if (y >= 0) break;
    }
    return -top;
  }

  for (const side of [0, 1] as const) {
    it(`a carrying Dog jumps 1.5× as high as a plain Dog (Dog on side ${side})`, () => {
      const normal = jumpPeak(dogMatch('ox', side), side, side);
      const carried = jumpPeak(carrying('ox', side), side, side);
      expect(normal).toBeCloseTo(physicsPeak(physicsOf('dog').jumpVelocity), 9);
      // Discrete frames: within 2% of exactly 1.5×.
      expect(carried / normal).toBeGreaterThan(1.5 * 0.98);
      expect(carried / normal).toBeLessThan(1.5 * 1.02);
      expect(carried).toBeCloseTo(physicsPeak(physicsOf('dog').jumpVelocity * Math.sqrt(1.5)), 9);
    });
  }

  it('an armed (not carrying) Dog jumps normally, and so does it after the spit', () => {
    const normal = jumpPeak(dogMatch(), 0, 0);
    expect(jumpPeak(armed(), 0, 0)).toBeCloseTo(normal, 9);
    const spat = run(carrying(), 0, 1, () => ({ dog: inputOf(Button.Hit) }));
    const after = run(spat.state, 0, 60, () => ({}), {
      park: true,
      until: (x) => !x.state.players[0].isAirborne,
    }).state;
    after.players[0].hitCooldownFrames = 100;
    expect(jumpPeak(after, 0, 0)).toBeCloseTo(normal, 9);
  });

  for (const rival of CHARACTER_IDS.filter((id) => id !== 'dog')) {
    it(`the ${rival} jumps as its stats say, even while the Dog carries`, () => {
      const expected = physicsPeak(physicsOf(rival).jumpVelocity);
      expect(jumpPeak(dogMatch(rival, 0), 1, 0)).toBeCloseTo(expected, 9);
      expect(jumpPeak(carrying(rival, 0), 1, 0)).toBeCloseTo(expected, 9);
    });
  }
});

describe('Fetch!: carrying right up to the net and a fence', () => {
  /** Steps with `inputs`, the carry kept full, so the Dog never spits. */
  function carryFor(start: SimState, side: Side, frames: number, inputs: Inputs): Run {
    return run(
      start,
      side,
      frames,
      (i) => {
        return inputs(i);
      },
      {
        until: (r) => {
          const c = fetchCarryOf(r.state, side);
          if (c) c.framesLeft = CARRY_FRAMES;
          return false;
        },
      },
    );
  }

  for (const side of [0, 1] as const) {
    for (const jumping of [false, true]) {
      it(`runs all the way to the net${jumping ? ', jumping,' : ''} and the ball never crosses it (Dog on side ${side})`, () => {
        const state = carrying('ox', side);
        const r = carryFor(state, side, 200, () => ({
          dog: jumping ? inputOf(toward(side), Button.Up) : inputOf(toward(side)),
        }));
        expect(fetchCarryOf(r.state, side)).toBeDefined();
        expect(eventsOf(r, 'fetchSpit')).toEqual([]);
        for (const s of r.states) {
          // The ball's leading edge never passes the net's near face.
          expect((s.net.x - s.ball.x) * dirOf(side)).toBeGreaterThanOrEqual(MIN_NET_GAP - 1e-9);
          expect(s.phase.kind).toBe('play');
        }
        // It got right to the net (no 30 px stay-back).
        const atNet = r.states.filter(
          (s) => Math.abs(s.players[side].x - netFeetXOf(s, side)) < 1e-9,
        );
        expect(atNet.length).toBeGreaterThan(0);
        // And jumping at the net, the ball rises above the tape on its own side.
        if (jumping) {
          expect(Math.min(...atNet.map((s) => s.ball.y))).toBeLessThan(
            netTopYOf(r.state) - BALL_RADIUS,
          );
        }
      });
    }

    it(`an Ox's Plow pushing the net in can't push the ball through it (Dog on side ${side})`, () => {
      const state = carrying('ox', side);
      fireSkill(state, other(side));
      const r = carryFor(state, side, 120, () => ({ dog: inputOf(toward(side)) }));
      for (const s of r.states) {
        expect((s.net.x - s.ball.x) * dirOf(side)).toBeGreaterThanOrEqual(MIN_NET_GAP - 1e-9);
      }
    });

    for (const jumping of [false, true]) {
      it(`against a Horse's fence${jumping ? ', jumping over it,' : ''} the ball never goes through it (Dog on side ${side})`, () => {
        const state = carrying('horse', side);
        fireSkill(state, other(side));
        const fence0 = fenceBoxOn(state, side);
        if (!fence0) throw new Error("the Horse should have a fence on the Dog's court");
        // Start behind the fence (on the wall side).
        const dog = state.players[side];
        dog.x = fence0.x - dirOf(side) * 120;
        const r = carryFor(state, side, 200, (i) => ({
          dog:
            jumping && i > 20 && i % 30 === 0
              ? inputOf(toward(side), Button.Up)
              : inputOf(toward(side)),
        }));
        let blockedFrames = 0;
        let passedFence = false;
        for (const s of r.states) {
          const fence = fenceBoxOn(s, side);
          if (!fence) continue;
          const overlapsX = Math.abs(s.ball.x - fence.x) < fence.halfWidth + BALL_RADIUS - 1e-9;
          const belowTop = s.ball.y + BALL_RADIUS > fence.topY + 1e-9;
          expect(overlapsX && belowTop).toBe(false);
          const ahead = (s.ball.x - fence.x) * dirOf(side);
          if (!s.players[side].isAirborne && ahead < 0) {
            // Pressed against it on the ground: ball stays on the wall side.
            expect(-ahead).toBeGreaterThanOrEqual(fence.halfWidth + BALL_RADIUS - 1e-9);
            blockedFrames += 1;
          }
          if (ahead > 0) passedFence = true;
          expect((s.net.x - s.ball.x) * dirOf(side)).toBeGreaterThanOrEqual(MIN_NET_GAP - 1e-9);
        }
        expect(blockedFrames).toBeGreaterThan(0);
        expect(eventsOf(r, 'fetchSpit')).toEqual([]);
        if (jumping) expect(passedFence).toBe(true);
      });
    }
  }
});
