import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { cloneState } from '../clone.ts';
import type { SimEvent } from '../events.ts';
import { hashState } from '../hash.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { liveMatch } from '../test-support.ts';
import { secToFrames } from '../time.ts';
import type { BallState, CharacterId, SimState } from '../index.ts';
import { cooldownFramesOf } from './activation.ts';
import { hairCloneTowerOf } from './hair-clone.ts';
import { perchOf } from './roosters-perch.ts';
import { panicOn, roarWaveOf } from './terrifying-roar.ts';

const tigerSkill = CHARACTERS.tiger.skill;
if (tigerSkill.id !== 'terrifyingRoar') throw new Error('the Tiger should have Terrifying Roar');
const spec = tigerSkill;
const PANIC_FRAMES = secToFrames(spec.panicSec);

/** Out of everyone's reach, high on the left: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 100, y: 40, vx: 0, vy: 0, isPowered: false };

type Inputs = (i: number) => readonly [InputFrame, InputFrame];
type Run = { state: SimState; events: SimEvent[]; states: SimState[] };

function run(start: SimState, frames: number, inputs: Inputs, ball = PARKED_BALL): Run {
  let state = start;
  const events: SimEvent[] = [];
  const states: SimState[] = [];
  for (let i = 0; i < frames; i++) {
    state.ball = { ...ball };
    const result = step(state, inputs(i));
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { state, events, states };
}

const idle: Inputs = () => [NO_INPUT, NO_INPUT];
const roarFirst: Inputs = (i) => [i === 0 ? inputOf(Button.Skill) : NO_INPUT, NO_INPUT];
const opponentHolds =
  (...buttons: Button[]): Inputs =>
  () => [NO_INPUT, inputOf(...buttons)];

/** A live match with a charged Tiger on the left. */
function tigerMatch(rival: CharacterId = 'ox'): SimState {
  const state = liveMatch('tiger', rival);
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...PARKED_BALL };
  return state;
}

/** Roars and runs until the wave is gone (it crosses the court well within a second). */
function roarAndWait(state: SimState, frames = 90): Run {
  return run(state, frames, roarFirst);
}

/** A Tiger roared and the opponent standing on the ground is panicked. */
function panickedMatch(rival: CharacterId = 'ox'): SimState {
  const { state } = roarAndWait(tigerMatch(rival));
  expect(panicOn(state, 1)).toBeDefined();
  return state;
}

describe('Terrifying Roar: cast', () => {
  it('rolls a wave from the Tiger after the wind-up, and starts the 18 s cooldown', () => {
    const start = tigerMatch();
    const tigerX = start.players[0].x;
    const { states } = run(start, spec.windupFrames + 1, roarFirst);
    expect(roarWaveOf(states[spec.windupFrames - 1] as SimState, 0)).toBeUndefined();
    const wave = roarWaveOf(states[spec.windupFrames] as SimState, 0);
    expect(wave?.dir).toBe(1);
    expect(wave?.x).toBeGreaterThanOrEqual(tigerX);
    expect(spec.cooldownSec).toBe(18);
    expect(states[0]?.players[0].skillCooldownFrames).toBe(cooldownFramesOf(spec));
  });

  it('works with the ball on either side', () => {
    for (const x of [100, 700]) {
      const { state } = run(tigerMatch(), 90, roarFirst, { ...PARKED_BALL, x });
      expect(panicOn(state, 1)).toBeDefined();
    }
  });

  it('can only be cast in live play', () => {
    const start = tigerMatch();
    start.phase = { kind: 'serve', framesLeft: 60 };
    const { state } = run(start, spec.windupFrames + 2, roarFirst);
    expect(roarWaveOf(state, 0)).toBeUndefined();
    expect(state.players[0].castFrames).toBe(0);
  });

  it('crosses the court in about 0.6 s, then is gone', () => {
    const { states } = roarAndWait(tigerMatch());
    const live = states.filter((s) => roarWaveOf(s, 0) !== undefined).length;
    expect(live).toBeGreaterThan(20);
    expect(live).toBeLessThanOrEqual(40);
    expect(roarWaveOf(states.at(-1) as SimState, 0)).toBeUndefined();
  });

  it('rolls right-to-left from a Tiger on the right', () => {
    const state = liveMatch('ox', 'tiger');
    state.players[1].skillCooldownFrames = 0;
    const { state: after } = run(state, 90, (i) => [
      NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ]);
    expect(panicOn(after, 0)).toBeDefined();
    expect(panicOn(after, 1)).toBeUndefined();
  });
});

describe('Terrifying Roar: hits', () => {
  it('panics an opponent on the ground, once, with a roarPanic event', () => {
    const { state, events } = roarAndWait(tigerMatch());
    expect(events.filter((e) => e.type === 'roarPanic')).toHaveLength(1);
    expect(events.find((e) => e.type === 'roarPanic')).toMatchObject({ side: 1 });
    expect(panicOn(state, 1)?.framesLeft).toBeGreaterThan(0);
    expect(panicOn(state, 0)).toBeUndefined();
  });

  it('panics an opponent in the air as it passes', () => {
    const start = tigerMatch();
    // Jump just before the wave arrives and stay up while it passes.
    const { state, events } = run(start, 90, (i) => [
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
      i >= spec.windupFrames + 8 && i < spec.windupFrames + 12 ? inputOf(Button.Up) : NO_INPUT,
    ]);
    expect(events.filter((e) => e.type === 'roarPanic')).toHaveLength(1);
    expect(panicOn(state, 1)).toBeDefined();
  });

  it('panics a Rooster on its perch', () => {
    const start = tigerMatch('rooster');
    start.players[1].skillCooldownFrames = 0;
    // The Rooster flaps onto the post first, then the Tiger roars.
    const perched = run(start, 30, (i) => [NO_INPUT, i === 0 ? inputOf(Button.Skill) : NO_INPUT]);
    expect(perchOf(perched.state, 1)).toBeDefined();
    const { state } = roarAndWait(perched.state);
    expect(panicOn(state, 1)).toBeDefined();
  });

  it('panics the whole Monkey tower', () => {
    const start = tigerMatch('monkey');
    start.players[1].skillCooldownFrames = 0;
    const towered = run(start, 30, (i) => [NO_INPUT, i === 0 ? inputOf(Button.Skill) : NO_INPUT]);
    expect(hairCloneTowerOf(towered.state, 1)).toBeDefined();
    const { state } = roarAndWait(towered.state);
    expect(panicOn(state, 1)).toBeDefined();
    // Holding right walks the tower left.
    const x0 = state.players[1].x;
    const { state: after } = run(state, 10, opponentHolds(Button.Right));
    expect(after.players[1].x).toBeLessThan(x0);
    const clones = hairCloneTowerOf(after, 1)?.clones ?? [];
    for (const clone of clones) expect(clone.x).toBe(after.players[1].x);
  });

  it('still hits a petrified opponent, and under Plow and Mountain', () => {
    const stone = tigerMatch();
    stone.players[1].stoneFrames = 60;
    expect(panicOn(roarAndWait(stone).state, 1)).toBeDefined();

    const plowed = tigerMatch();
    plowed.effects.push({ kind: 'plow', owner: 1, framesLeft: 200, targetX: 500, slideSpeed: 8 });
    expect(panicOn(roarAndWait(plowed).state, 1)).toBeDefined();

    const goat = tigerMatch('goat');
    goat.players[1].skillCooldownFrames = 0;
    const raised = run(goat, 30, (i) => [NO_INPUT, i === 0 ? inputOf(Button.Skill) : NO_INPUT]);
    expect(raised.state.effects.some((e) => e.kind === 'mountain')).toBe(true);
    expect(panicOn(roarAndWait(raised.state).state, 1)).toBeDefined();
  });
});

describe('Terrifying Roar: panic', () => {
  it('swaps left and right', () => {
    const state = panickedMatch();
    const x0 = state.players[1].x;
    const { state: after } = run(state, 10, opponentHolds(Button.Left));
    expect(after.players[1].x).toBeGreaterThan(x0);
  });

  it('runs slower', () => {
    const calm = tigerMatch();
    calm.players[1].x = 600;
    const panicked = panickedMatch();
    panicked.players[1].x = 600;
    const calmRun = run(calm, 10, opponentHolds(Button.Right)).state.players[1].x - 600;
    const scaredRun = 600 - run(panicked, 10, opponentHolds(Button.Right)).state.players[1].x;
    const { runSpeed } = physicsOf('ox');
    expect(calmRun).toBeCloseTo(10 * runSpeed);
    expect(scaredRun).toBeCloseTo(10 * runSpeed * spec.panicRunScale);
  });

  it('keeps jump, hit and dive working', () => {
    const state = panickedMatch();
    const jumped = run(state, 2, opponentHolds(Button.Up)).state;
    expect(jumped.players[1].isAirborne).toBe(true);

    const dived = run(panickedMatch(), 1, opponentHolds(Button.Left, Button.Hit)).state;
    // Holding left with hit dives right (swapped).
    expect(dived.players[1].dive?.dir).toBe(1);
  });

  it('lasts 2 s of live play', () => {
    const { states } = run(tigerMatch(), 90 + PANIC_FRAMES, roarFirst);
    const panicked = states.filter((s) => panicOn(s, 1) !== undefined).length;
    // Counted down from the frame it hits (which it already acts on): 2 s of play either way.
    expect(panicked).toBe(PANIC_FRAMES - 1);
  });

  it('ends on the first frame after the rally', () => {
    const state = panickedMatch();
    state.phase = { kind: 'point', framesLeft: 60, scorer: 0 };
    const { state: after } = run(state, 1, idle);
    expect(panicOn(after, 1)).toBeUndefined();
  });

  it('ends with the rally, wave and all', () => {
    const { state } = run(tigerMatch(), spec.windupFrames + 3, roarFirst);
    expect(roarWaveOf(state, 0)).toBeDefined();
    startRound(state);
    expect(roarWaveOf(state, 0)).toBeUndefined();
    const panicked = panickedMatch();
    startRound(panicked);
    expect(panicOn(panicked, 1)).toBeUndefined();
  });
});

describe('Terrifying Roar: determinism', () => {
  it('clones, hashes and replays the wave and the panic', () => {
    const { states } = run(tigerMatch(), spec.windupFrames + 10, roarFirst);
    const mid = states.at(-1) as SimState;
    expect(roarWaveOf(mid, 0)).toBeDefined();
    const copy = cloneState(mid);
    expect(hashState(copy)).toBe(hashState(mid));
    const a = run(mid, 60, idle).state;
    const b = run(copy, 60, idle).state;
    expect(hashState(a)).toBe(hashState(b));
    expect(roarWaveOf(copy, 0)?.x).toBe(roarWaveOf(mid, 0)?.x);

    const moved = cloneState(mid);
    const wave = roarWaveOf(moved, 0);
    if (wave) wave.x += 1;
    expect(hashState(moved)).not.toBe(hashState(mid));
  });
});
