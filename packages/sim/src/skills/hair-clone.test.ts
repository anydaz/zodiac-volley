import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { GROUND_Y, HIT_COOLDOWN_FRAMES } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { step } from '../step.ts';
import { hitboxCentreY } from '../systems/ball-physics.ts';
import { feetRangeX, floorYOf } from '../systems/court.ts';
import { liveMatch } from '../test-support.ts';
import type { BallState, PlayerState, SimState } from '../index.ts';
import { cooldownFramesOf, skillConditionMet } from './activation.ts';
import { mirroredXOf, monkeyDoubleOf } from './hair-clone.ts';

const monkeySkill = CHARACTERS.monkey.skill;
if (monkeySkill.id !== 'hairClone') throw new Error('the Monkey should have Hair Clone');
const spec = monkeySkill;
const COOLDOWN_FRAMES = cooldownFramesOf(spec);
const DURATION_FRAMES = spec.durationSec * 60;
const RUN_SPEED = physicsOf('monkey').runSpeed;

/** Out of everyone's reach, high on the right: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 700, y: 40, vx: 0, vy: 0, isPowered: false };

type Inputs = (i: number) => readonly [InputFrame, InputFrame];
type Run = { state: SimState; events: SimEvent[]; states: SimState[] };

/** Steps `frames` frames, parking the ball first unless `freeBall`. */
function run(start: SimState, frames: number, inputs: Inputs, freeBall = false): Run {
  let state = start;
  const events: SimEvent[] = [];
  const states: SimState[] = [];
  for (let i = 0; i < frames; i++) {
    if (!freeBall) state.ball = { ...PARKED_BALL };
    const result = step(state, inputs(i));
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { state, events, states };
}

const idle: Inputs = () => [NO_INPUT, NO_INPUT];
const hold =
  (...buttons: number[]): Inputs =>
  () => [inputOf(...buttons), NO_INPUT];
const pressSkill = hold(Button.Skill);

/** A live match with a charged Monkey on the left at x = 120. */
function monkeyMatch(setup?: (s: SimState) => void): SimState {
  const state = liveMatch('monkey', 'ox');
  state.players[0].skillCooldownFrames = 0;
  state.players[0].x = 120;
  state.ball = { ...PARKED_BALL };
  setup?.(state);
  return state;
}

/** The double's body; fails the test if there is none. */
function doubleOf(state: SimState): PlayerState {
  const body = monkeyDoubleOf(state, 0)?.body;
  if (!body) throw new Error('expected a double');
  return body;
}

/** A Monkey with its double just out. */
const castMatch = (setup?: (s: SimState) => void): SimState =>
  run(monkeyMatch(setup), 1, pressSkill).state;

/** Puts the ball still on `p`'s hitbox centre, so they touch it next frame. */
function ballOn(state: SimState, p: PlayerState, dx = 0): void {
  state.ball = { x: p.x + dx, y: hitboxCentreY(p), vx: 0, vy: 0, isPowered: false };
}

describe('Hair Clone (Monkey)', () => {
  it('is a 4 / 2 / 3 Monkey with a 25 s cooldown and a 3 s double', () => {
    expect(CHARACTERS.monkey.stats).toEqual({ speed: 4, power: 2, size: 3 });
    expect(spec.cooldownSec).toBe(25);
    expect(DURATION_FRAMES).toBe(180);
  });

  describe('casting', () => {
    it('spawns a double mirrored around the centre of the half, ball on either side', () => {
      for (const ballX of [200, 600]) {
        const start = monkeyMatch((s) => (s.ball.x = ballX));
        expect(skillConditionMet(start, 0)).toBe(true);
        const { state, events } = run(start, 1, pressSkill, true);
        const range = feetRangeX(state, state.players[0]);
        expect(doubleOf(state).x).toBe(range.min + range.max - 120);
        expect(doubleOf(state).y).toBe(state.players[0].y);
        expect(events).toContainEqual(
          expect.objectContaining({ type: 'skillFire', skill: 'hairClone' }),
        );
      }
    });

    it('spawns in the air, at the Monkey’s height', () => {
      const { state: airborne } = run(monkeyMatch(), 4, hold(Button.Up));
      const { state } = run(airborne, 1, pressSkill);
      const monkey = state.players[0];
      expect(monkey.isAirborne).toBe(true);
      expect(doubleOf(state).y).toBe(monkey.y);
      expect(doubleOf(state).isAirborne).toBe(true);
    });

    it('only casts in live play', () => {
      const start = monkeyMatch((s) => (s.phase = { kind: 'serve', framesLeft: 30 }));
      const { state } = run(start, 1, pressSkill);
      expect(monkeyDoubleOf(state, 0)).toBeUndefined();
    });
  });

  describe('mirroring', () => {
    it('runs the other way and jumps at the same moment', () => {
      const start = castMatch();
      const x0 = doubleOf(start).x;
      const { state } = run(start, 10, hold(Button.Right));
      expect(state.players[0].x).toBeCloseTo(120 + 10 * RUN_SPEED, 9);
      expect(doubleOf(state).x).toBeCloseTo(x0 - 10 * RUN_SPEED, 9);

      const { state: jumped } = run(state, 1, hold(Button.Up));
      expect(doubleOf(jumped).isAirborne).toBe(true);
      expect(doubleOf(jumped).vy).toBe(jumped.players[0].vy);
    });

    it('stays in the Monkey’s half: clamped at the wall and the net', () => {
      const { states } = run(castMatch(), 60, hold(Button.Left));
      const last = states.at(-1);
      if (!last) throw new Error('no states');
      const range = feetRangeX(last, last.players[0]);
      expect(last.players[0].x).toBe(range.min);
      expect(doubleOf(last).x).toBe(range.max);
    });

    it('stays inside a half the net was pulled into', () => {
      const start = castMatch((s) => {
        s.net.x = 250;
        s.effects.push({ kind: 'plow', owner: 1, framesLeft: 300, targetX: 250, slideSpeed: 8.5 });
      });
      const range = feetRangeX(start, start.players[0]);
      expect(doubleOf(start).x).toBe(mirroredXOf(start, { ...start.players[0], x: 120 }));
      const { states } = run(start, 60, hold(Button.Left));
      for (const s of states) {
        expect(doubleOf(s).x).toBeGreaterThanOrEqual(range.min);
        expect(doubleOf(s).x).toBeLessThanOrEqual(range.max);
      }
    });

    it('rides a Goat’s raised floor', () => {
      const start = castMatch((s) => {
        s.effects.push({
          kind: 'mountain',
          owner: 0,
          framesLeft: 200,
          totalFrames: 300,
          rampFrames: 18,
          heightPx: 45,
        });
      });
      const { states } = run(start, 30, idle);
      for (const s of states) {
        expect(doubleOf(s).y).toBe(floorYOf(s, 0));
        expect(doubleOf(s).isAirborne).toBe(false);
      }
      const last = states.at(-1) as SimState;
      expect(doubleOf(last).y).toBe(last.players[0].y);
      expect(last.players[0].y).toBe(GROUND_Y - 45);
    });

    it('freezes while Stone Gaze holds the Monkey', () => {
      const start = castMatch();
      start.players[0].stoneFrames = 30;
      const x0 = doubleOf(start).x;
      const { state } = run(start, 10, hold(Button.Right, Button.Up));
      expect(doubleOf(state).x).toBe(x0);
      expect(doubleOf(state).isAirborne).toBe(false);
      expect(doubleOf(state).stoneFrames).toBe(state.players[0].stoneFrames);
    });
  });

  describe('touches', () => {
    it('bumps for the Monkey, and both then wait before the next touch', () => {
      const start = castMatch();
      ballOn(start, doubleOf(start));
      const { state, events } = run(start, 1, idle, true);
      expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 0 }));
      expect(doubleOf(state).hitCooldownFrames).toBe(HIT_COOLDOWN_FRAMES);
      expect(state.players[0].hitCooldownFrames).toBe(HIT_COOLDOWN_FRAMES);
    });

    it('spikes, aimed with the Monkey’s held direction', () => {
      const start = castMatch();
      const body = doubleOf(start);
      body.isAirborne = true;
      body.y = 300;
      body.spikeFrames = 5;
      ballOn(start, body);
      const { state, events } = run(start, 1, hold(Button.Right), true);
      expect(events).toContainEqual(expect.objectContaining({ type: 'spike', side: 0 }));
      expect(state.ball.vx).toBeGreaterThan(0);
    });

    it('leaves a ball both could touch to the Monkey', () => {
      const start = castMatch();
      const body = doubleOf(start);
      // Side by side, the ball between them; only the double has a spike armed.
      body.x = start.players[0].x + 40;
      body.spikeFrames = 5;
      ballOn(start, start.players[0], 20);
      const { events } = run(start, 1, idle, true);
      expect(events.filter((e) => e.type === 'bump' || e.type === 'spike')).toEqual([
        expect.objectContaining({ type: 'bump', side: 0 }),
      ]);
    });
  });

  describe('duration', () => {
    it('lasts 180 live frames from the cast, holding the cooldown, then vanishes', () => {
      const cast = run(monkeyMatch(), 1, pressSkill);
      // The cast frame is the first of the 180.
      const { states, events } = run(cast.state, DURATION_FRAMES - 1, idle);
      expect(states.at(-2) && monkeyDoubleOf(states.at(-2) as SimState, 0)).toBeDefined();
      expect(states.at(-2)?.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
      const last = states.at(-1) as SimState;
      expect(monkeyDoubleOf(last, 0)).toBeUndefined();
      expect(events).toContainEqual(expect.objectContaining({ type: 'doubleVanish', side: 0 }));
      // The cooldown counts from the frame it vanishes.
      expect(last.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 1);
      const { state } = run(last, 10, idle);
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 11);
    });

    it('ends at once when the rally ends', () => {
      const start = castMatch();
      start.phase = { kind: 'point', framesLeft: 60, scorer: 1 };
      const { state, events } = run(start, 1, idle);
      expect(monkeyDoubleOf(state, 0)).toBeUndefined();
      expect(events).toContainEqual(expect.objectContaining({ type: 'doubleVanish', side: 0 }));
    });
  });
});
