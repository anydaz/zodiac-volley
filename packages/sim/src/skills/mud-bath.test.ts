import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { cloneState } from '../clone.ts';
import { DIVE_FRAMES } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { hashState } from '../hash.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { step } from '../step.ts';
import { liveMatch } from '../test-support.ts';
import { secToFrames } from '../time.ts';
import type { BallState, CharacterId, SimState } from '../index.ts';
import { cooldownFramesOf } from './activation.ts';
import { hairCloneTowerOf } from './hair-clone.ts';
import { mudBathOn, mudOn } from './mud-bath.ts';
import { perchOf } from './roosters-perch.ts';

const pigSkill = CHARACTERS.pig.skill;
if (pigSkill.id !== 'mudBath') throw new Error('the Pig should have Mud Bath');
const spec = pigSkill;
const MUD_FRAMES = secToFrames(spec.durationSec);

/** Out of everyone's reach, high on the left: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 100, y: 40, vx: 0, vy: 0, isPowered: false };

type Inputs = (i: number) => readonly [InputFrame, InputFrame];
type Run = { state: SimState; events: SimEvent[]; states: SimState[] };

function run(
  start: SimState,
  frames: number,
  inputs: Inputs,
  ball: BallState | null = PARKED_BALL,
): Run {
  let state = start;
  const events: SimEvent[] = [];
  const states: SimState[] = [];
  for (let i = 0; i < frames; i++) {
    if (ball) state.ball = { ...ball };
    const result = step(state, inputs(i));
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { state, events, states };
}

const idle: Inputs = () => [NO_INPUT, NO_INPUT];
const castFirst: Inputs = (i) => [i === 0 ? inputOf(Button.Skill) : NO_INPUT, NO_INPUT];
const opponentHolds =
  (...buttons: Button[]): Inputs =>
  () => [NO_INPUT, inputOf(...buttons)];
/** The opponent presses (not holds) these buttons on frame 0 only. */
const opponentPresses =
  (...buttons: Button[]): Inputs =>
  (i) => [NO_INPUT, i === 0 ? inputOf(...buttons) : NO_INPUT];

/** A live match with a charged Pig on the left. */
function pigMatch(rival: CharacterId = 'ox'): SimState {
  const state = liveMatch('pig', rival);
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...PARKED_BALL };
  return state;
}

/** The Pig belly-flopped and the opponent is standing in the mud. */
function muddyMatch(rival: CharacterId = 'ox'): SimState {
  const { state } = run(pigMatch(rival), spec.windupFrames + 2, castFirst);
  expect(mudOn(state, 1)).toBeDefined();
  return state;
}

/** Highest the opponent's feet rise above where they started, over `frames`. */
function maxRise(start: SimState, inputs: Inputs, frames = 60): number {
  const floorY = start.players[1].y;
  const { states } = run(start, frames, inputs);
  return Math.max(...states.map((s) => floorY - s.players[1].y));
}

/** How far the opponent moves along x in `frames` with `inputs`. */
function distance(start: SimState, inputs: Inputs, frames: number): number {
  const x0 = start.players[1].x;
  return Math.abs(run(start, frames, inputs).state.players[1].x - x0);
}

describe('Mud Bath: cast and timing', () => {
  it('lands on the opponent after the wind-up, and starts the 25 s cooldown', () => {
    const { states } = run(pigMatch(), spec.windupFrames + 1, castFirst);
    expect(mudBathOn(states[spec.windupFrames - 1] as SimState, 1)).toBeUndefined();
    expect(mudBathOn(states[spec.windupFrames] as SimState, 1)).toBeDefined();
    expect(mudBathOn(states[spec.windupFrames] as SimState, 0)).toBeUndefined();
    expect(spec.cooldownSec).toBe(25);
    expect(states[0]?.players[0].skillCooldownFrames).toBe(cooldownFramesOf(spec));
  });

  it('can be cast with the ball on either side, and in the air', () => {
    for (const x of [100, 700]) {
      const { state } = run(pigMatch(), spec.windupFrames + 1, castFirst, { ...PARKED_BALL, x });
      expect(mudBathOn(state, 1)).toBeDefined();
    }
    const jumping = pigMatch();
    jumping.players[0].isAirborne = true;
    jumping.players[0].vy = -10;
    jumping.players[0].y -= 40;
    expect(mudBathOn(run(jumping, spec.windupFrames + 1, castFirst).state, 1)).toBeDefined();
  });

  it('can not be cast during the serve countdown', () => {
    const start = pigMatch();
    start.phase = { kind: 'serve', framesLeft: 60 };
    const { state } = run(start, spec.windupFrames + 2, castFirst);
    expect(mudBathOn(state, 1)).toBeUndefined();
    expect(state.players[0].castFrames).toBe(0);
  });

  it('lasts 240 live frames, then dries up', () => {
    const { states } = run(pigMatch(), spec.windupFrames + MUD_FRAMES + 30, castFirst);
    expect(MUD_FRAMES).toBe(240);
    expect(states.filter((s) => mudBathOn(s, 1) !== undefined)).toHaveLength(240);
    expect(mudBathOn(states.at(-1) as SimState, 1)).toBeUndefined();
  });

  it('dries at once when the rally ends', () => {
    const state = muddyMatch();
    state.phase = { kind: 'point', framesLeft: 60, scorer: 0 };
    const after = step(state, [NO_INPUT, NO_INPUT]).state;
    expect(mudBathOn(after, 1)).toBeUndefined();
  });

  it('holds the cooldown while the mud is down, and starts it when it dries', () => {
    const { states } = run(pigMatch(), spec.windupFrames + MUD_FRAMES + 10, castFirst);
    const full = cooldownFramesOf(spec);
    const dryAt = states.findIndex((s, i) => i > spec.windupFrames && !mudBathOn(s, 1));
    expect(states[dryAt - 1]?.players[0].skillCooldownFrames).toBe(full);
    expect(states.at(-1)?.players[0].skillCooldownFrames).toBeLessThan(full);
    expect(states.at(-1)?.players[0].skillCooldownFrames).toBeGreaterThan(full - 20);
  });

  it("keeps each Pig's mud separate in Pig vs Pig", () => {
    const state = pigMatch('pig');
    state.players[1].skillCooldownFrames = 0;
    const both: Inputs = (i) => {
      const press = i === 0 ? inputOf(Button.Skill) : NO_INPUT;
      return [press, press];
    };
    const after = run(state, spec.windupFrames + 2, both).state;
    expect(mudOn(after, 0)?.owner).toBe(1);
    expect(mudOn(after, 1)?.owner).toBe(0);
  });
});

describe('Mud Bath: what the mud does', () => {
  it('slows the run to 75%', () => {
    const { runSpeed } = physicsOf('ox');
    expect(distance(muddyMatch(), opponentHolds(Button.Right), 10)).toBeCloseTo(
      10 * runSpeed * 0.75,
      6,
    );
    expect(distance(pigMatch(), opponentHolds(Button.Right), 10)).toBeCloseTo(10 * runSpeed, 6);
  });

  it('turns the jump into a squelch hop about 15% of the normal height', () => {
    const normal = maxRise(pigMatch(), opponentHolds(Button.Up));
    const hop = maxRise(muddyMatch(), opponentPresses(Button.Up));
    expect(hop / normal).toBeGreaterThan(0.12);
    expect(hop / normal).toBeLessThan(0.18);
    const { events } = run(muddyMatch(), 2, opponentPresses(Button.Up));
    expect(events.some((e) => e.type === 'mudHop' && e.side === 1)).toBe(true);
    expect(events.some((e) => e.type === 'jump')).toBe(false);
  });

  it('never spikes from a hop: a touch in it is a bump', () => {
    const state = muddyMatch();
    const after = run(state, 6, (i) => [
      NO_INPUT,
      i === 0 ? inputOf(Button.Up) : i === 3 ? inputOf(Button.Hit) : NO_INPUT,
    ]).state;
    expect(after.players[1].isAirborne).toBe(true);
    expect(after.players[1].spikeFrames).toBe(0);

    // The ball drops onto the hopping opponent's head.
    const p = after.players[1];
    const { radius } = physicsOf(p.character);
    after.ball = { x: p.x, y: p.y - 2 * radius - 25, vx: 0, vy: 2, isPowered: false };
    const { events } = run(after, 10, () => [NO_INPUT, inputOf(Button.Hit)], null);
    expect(events.some((e) => e.type === 'bump' && e.side === 1)).toBe(true);
    expect(events.some((e) => e.type === 'spike')).toBe(false);
  });

  it('turns a dive into a belly-slide half as long', () => {
    const dive: Inputs = (i) => [NO_INPUT, i === 0 ? inputOf(Button.Left, Button.Hit) : NO_INPUT];
    const normal = distance(pigMatch(), dive, DIVE_FRAMES + 2);
    const slide = distance(muddyMatch(), dive, DIVE_FRAMES + 2);
    expect(slide).toBeGreaterThan(0);
    expect(slide / normal).toBeCloseTo(0.5, 1);
  });

  it('never touches the ball', () => {
    const ball: BallState = { x: 520, y: 60, vx: 3.5, vy: -2, isPowered: true };
    const clean = pigMatch();
    clean.ball = { ...ball };
    const muddy = muddyMatch();
    muddy.ball = { ...ball };
    const a = run(clean, 30, idle, null).state.ball;
    const b = run(muddy, 30, idle, null).state.ball;
    expect(b).toEqual(a);
  });

  it('only sticks once a player in the air comes down into it', () => {
    const state = pigMatch();
    // The opponent jumps just before the mud lands.
    const jump: Inputs = (i) => [
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
      i === spec.windupFrames - 2 ? inputOf(Button.Up) : NO_INPUT,
    ];
    const { states } = run(state, spec.windupFrames + 60, jump);
    const landed = states[spec.windupFrames + 1] as SimState;
    expect(mudBathOn(landed, 1)).toBeDefined();
    expect(landed.players[1].isAirborne).toBe(true);
    expect(mudOn(landed, 1)).toBeUndefined();
    // Still a real jump in the air: hit arms a spike.
    const swing = step(landed, [NO_INPUT, inputOf(Button.Hit)]).state;
    expect(swing.players[1].spikeFrames).toBeGreaterThan(0);
    const after = states.at(-1) as SimState;
    expect(after.players[1].isAirborne).toBe(false);
    expect(mudOn(after, 1)).toBeDefined();
  });

  it("never touches the Pig's own side", () => {
    const state = muddyMatch();
    expect(mudOn(state, 0)).toBeUndefined();
    const { runSpeed } = physicsOf('pig');
    const x0 = state.players[0].x;
    const after = run(state, 10, () => [inputOf(Button.Left), NO_INPUT]).state;
    expect(x0 - after.players[0].x).toBeCloseTo(10 * runSpeed, 6);
  });
});

describe("Mud Bath: the opponent's own skill", () => {
  it('leaves a Rabbit with Moon Leap up alone, and muddies it without', () => {
    const state = muddyMatch('rabbit');
    expect(mudOn(state, 1)).toBeDefined();
    state.players[1].skillCooldownFrames = 0;
    const buffed = run(state, 2, opponentPresses(Button.Skill)).state;
    expect(mudOn(buffed, 1)).toBeUndefined();
    const { runSpeed } = physicsOf('rabbit');
    expect(distance(buffed, opponentHolds(Button.Left), 10)).toBeCloseTo(10 * runSpeed, 6);
    const normal = maxRise(pigMatch('rabbit'), opponentHolds(Button.Up));
    expect(maxRise(buffed, opponentHolds(Button.Up))).toBeGreaterThan(normal);
  });

  it('stops a Monkey tower jumping, and slows its walk', () => {
    const state = pigMatch('monkey');
    state.players[1].skillCooldownFrames = 0;
    const tower = run(state, 20, (i) => [
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ]).state;
    expect(hairCloneTowerOf(tower, 1)).toBeDefined();
    expect(mudOn(tower, 1)).toBeDefined();
    const jumped = run(tower, 20, opponentHolds(Button.Up));
    expect(jumped.states.every((s) => !s.players[1].isAirborne)).toBe(true);
    expect(jumped.events.some((e) => e.type === 'jump' || e.type === 'mudHop')).toBe(false);
    const { runSpeed } = physicsOf('monkey');
    expect(distance(tower, opponentHolds(Button.Right), 10)).toBeCloseTo(
      10 * runSpeed * 0.6 * 0.75,
      6,
    );
  });

  it('leaves a Rooster on its perch alone, and catches it when it hops down', () => {
    const state = pigMatch('rooster');
    state.players[1].skillCooldownFrames = 0;
    // The Rooster flaps up first, then the Pig splashes.
    const up = run(state, 25, opponentPresses(Button.Skill)).state;
    expect(perchOf(up, 1)?.stage).toBe('perched');
    const muddy = run(up, spec.windupFrames + 2, castFirst).state;
    expect(mudBathOn(muddy, 1)).toBeDefined();
    // A full jump from the post.
    const normal = maxRise(pigMatch('rooster'), opponentHolds(Button.Up));
    expect(maxRise(muddy, opponentHolds(Button.Up))).toBeCloseTo(normal, 0);
    expect(mudOn(muddy, 1)).toBeUndefined();

    // Time's up on the post while the mud is still down: it hops down into it.
    const perch = perchOf(muddy, 1);
    if (perch) perch.framesLeft = 1;
    const down = run(muddy, 40, idle).state;
    expect(perchOf(down, 1)).toBeUndefined();
    expect(mudOn(down, 1)).toBeDefined();
  });

  it("rises and sinks with a Goat's Mountain floor", () => {
    const state = pigMatch('goat');
    state.players[1].skillCooldownFrames = 0;
    const raised = run(state, 60, (i) => [
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ]).state;
    expect(mudOn(raised, 1)).toBeDefined();
    const floorY = raised.players[1].y;
    expect(floorY).toBeLessThan(440);
    // Still muddy up there: the hop is tiny and lands back on the raised floor.
    const normal = maxRise(pigMatch('goat'), opponentHolds(Button.Up));
    const hop = run(raised, 40, opponentPresses(Button.Up));
    const rise = Math.max(...hop.states.map((s) => floorY - s.players[1].y));
    expect(rise / normal).toBeLessThan(0.18);
    expect(hop.state.players[1].isAirborne).toBe(false);
  });
});

describe('Mud Bath: rollback', () => {
  it('is cloned and hashed with the state', () => {
    const state = muddyMatch();
    const copy = cloneState(state);
    expect(hashState(copy)).toBe(hashState(state));
    const mud = mudBathOn(copy, 1);
    if (mud) mud.framesLeft -= 1;
    expect(hashState(copy)).not.toBe(hashState(state));
    expect(mudBathOn(state, 1)?.framesLeft).not.toBe(mud?.framesLeft);
  });
});
