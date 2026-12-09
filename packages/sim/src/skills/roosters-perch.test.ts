import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { GROUND_Y, NET_CENTER_X, NET_TOP_Y } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { canTouch, hitboxCentreY } from '../systems/ball-physics.ts';
import { spikeVelocity } from '../systems/ball.ts';
import { netTopYOf } from '../systems/court.ts';
import { liveMatch } from '../test-support.ts';
import { secToFrames } from '../time.ts';
import type { BallState, CharacterId, SimState } from '../index.ts';
import { cooldownFramesOf, skillConditionMet } from './activation.ts';
import { perchOf } from './roosters-perch.ts';

const roosterSkill = CHARACTERS.rooster.skill;
if (roosterSkill.id !== 'roostersPerch') throw new Error('the Rooster should have its Perch');
const spec = roosterSkill;
const PERCH_FRAMES = secToFrames(spec.durationSec);
/** Where a perched Rooster's feet are: on its nest on the net top. */
const NEST_TOP_Y = NET_TOP_Y - spec.nestHeightPx;

/** Out of everyone's reach, high on the right: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 700, y: 60, vx: 0, vy: 0, isPowered: false };

/** A live match with a charged Rooster on the left. */
function roosterMatch(opponent: CharacterId = 'ox'): SimState {
  const state = liveMatch('rooster', opponent);
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...PARKED_BALL };
  return state;
}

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
const rooster =
  (input: (i: number) => InputFrame): Inputs =>
  (i) => [input(i), NO_INPUT];
const pressSkillFirst = rooster((i) => (i === 0 ? inputOf(Button.Skill) : NO_INPUT));

/** A Rooster that has just landed on the post. */
function perchedMatch(opponent: CharacterId = 'ox'): SimState {
  const { state } = run(roosterMatch(opponent), spec.flapFrames, pressSkillFirst);
  expect(perchOf(state, 0)?.stage).toBe('perched');
  return state;
}

describe('Rooster’s Perch (Rooster)', () => {
  it('is a 3 / 4 / 2 Rooster with a 22 s cooldown', () => {
    expect(CHARACTERS.rooster.stats).toEqual({ speed: 3, power: 4, size: 2 });
    expect(spec.cooldownSec).toBe(22);
    expect(PERCH_FRAMES).toBe(360);
  });

  it('can be cast from the floor with the ball on either side', () => {
    const state = roosterMatch();
    expect(skillConditionMet(state, 0)).toBe(true);
    state.ball.x = 200;
    expect(skillConditionMet(state, 0)).toBe(true);
  });

  it('does nothing in the air and keeps the charge', () => {
    const start = roosterMatch();
    const { state: airborne } = run(
      start,
      3,
      rooster(() => inputOf(Button.Up)),
    );
    expect(airborne.players[0].isAirborne).toBe(true);
    expect(skillConditionMet(airborne, 0)).toBe(false);
    const { state, events } = run(
      airborne,
      1,
      rooster(() => inputOf(Button.Skill)),
    );
    expect(perchOf(state, 0)).toBeUndefined();
    expect(state.players[0].skillCooldownFrames).toBe(0);
    expect(events.some((e) => e.type === 'skillCast')).toBe(false);
  });

  it('does nothing outside a live rally and keeps the charge', () => {
    const start = roosterMatch();
    start.phase = { kind: 'serve', framesLeft: 100 };
    const { state } = run(start, 1, pressSkillFirst);
    expect(perchOf(state, 0)).toBeUndefined();
    expect(state.players[0].skillCooldownFrames).toBe(0);
  });

  it('flaps onto the post along an arc, and lands with its feet on the nest', () => {
    const { states, events } = run(roosterMatch(), spec.flapFrames, pressSkillFirst);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'skillFire', skill: 'roostersPerch' }),
    );
    const midway = states[spec.flapFrames / 2 - 1];
    const start = roosterMatch().players[0];
    const straightLineY = (start.y + NEST_TOP_Y) / 2;
    expect(midway?.players[0].y).toBeLessThan(straightLineY);
    expect(midway?.players[0].isAirborne).toBe(true);

    const landed = states[spec.flapFrames - 1];
    expect(landed?.players[0]).toMatchObject({ x: NET_CENTER_X, y: NEST_TOP_Y, isAirborne: false });
  });

  it('can’t touch the ball on the way up', () => {
    const start = run(roosterMatch(), 6, pressSkillFirst).state;
    const p = start.players[0];
    // Right on its hitbox, still for this frame.
    const ball: BallState = {
      x: p.x,
      y: hitboxCentreY(p) - 20,
      vx: 0,
      vy: -0.42,
      isPowered: false,
    };
    start.ball = ball;
    expect(canTouch(start, p, ball)).toBe(false);
    const { events } = run(start, 1, idle, true);
    expect(events.some((e) => e.type === 'bump' || e.type === 'spike')).toBe(false);
  });

  it('follows the net when an Ox slides it, every frame', () => {
    const state = perchedMatch('ox');
    state.players[1].skillCooldownFrames = 0;
    const ox = (i: number): readonly [InputFrame, InputFrame] => [
      NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ];
    const { states } = run(state, 60, ox);
    expect(states.some((s) => s.net.x !== NET_CENTER_X)).toBe(true);
    for (const s of states) {
      expect(s.players[0].x).toBe(s.net.x);
      expect(s.players[0].y).toBe(netTopYOf(s));
    }
  });

  it('rides the net top up and down with a Goat’s Mountain', () => {
    const state = perchedMatch('goat');
    state.players[1].skillCooldownFrames = 0;
    const goat = (i: number): readonly [InputFrame, InputFrame] => [
      NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ];
    // The Mountain outlasts the perch: watch only while the Rooster is on the post.
    const { states } = run(state, PERCH_FRAMES - 2, goat);
    expect(states.some((s) => netTopYOf(s) < NET_TOP_Y)).toBe(true);
    for (const s of states) {
      expect(s.players[0].y).toBe(netTopYOf(s));
      expect(s.players[0].x).toBe(s.net.x);
    }
  });

  it('ignores left and right on the post', () => {
    const state = perchedMatch();
    const { state: after } = run(
      state,
      20,
      rooster(() => inputOf(Button.Left)),
    );
    expect(after.players[0]).toMatchObject({ x: NET_CENTER_X, y: NEST_TOP_Y });
  });

  it('jumps like on the sand, without double jumps or drift, and lands back on the post', () => {
    const state = perchedMatch();
    const { jumpVelocity } = physicsOf('rooster');
    // Jump, then hold up + right all the way: the up held in the air must not jump again.
    const { states } = run(
      state,
      60,
      rooster(() => inputOf(Button.Up, Button.Right)),
    );
    const first = states[0]?.players[0];
    expect(first?.isAirborne).toBe(true);
    expect(first?.vy).toBeCloseTo(jumpVelocity + 0.75);
    const landing = states.findIndex((s, i) => i > 0 && !s.players[0].isAirborne);
    expect(landing).toBeGreaterThan(10);
    for (const s of states.slice(0, landing)) expect(s.players[0].x).toBe(NET_CENTER_X);
    // Each frame in the air the speed only changes by gravity.
    for (let i = 1; i < landing; i++) {
      const vy = states[i]?.players[0].vy ?? 0;
      expect(vy - (states[i - 1]?.players[0].vy ?? 0)).toBeCloseTo(0.75);
    }
    expect(states[landing]?.players[0]).toMatchObject({ x: NET_CENTER_X, y: NEST_TOP_Y });
  });

  it('bumps the ball on the opponent’s side of the net', () => {
    const state = perchedMatch();
    const p = state.players[0];
    state.ball = { x: p.x + 30, y: hitboxCentreY(p) - 30, vx: 0, vy: 0, isPowered: false };
    const { events } = run(state, 1, idle, true);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 0 }));
  });

  it('bumps the ball on its own side of the net', () => {
    const state = perchedMatch();
    const p = state.players[0];
    state.ball = { x: p.x - 30, y: hitboxCentreY(p) - 30, vx: 0, vy: 0, isPowered: false };
    const { events } = run(state, 1, idle, true);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 0 }));
  });

  it('spikes from a jump off the post, aimed with the held direction', () => {
    const jumped = run(
      perchedMatch(),
      8,
      rooster(() => inputOf(Button.Up)),
    ).state;
    const armed = run(
      jumped,
      1,
      rooster(() => inputOf(Button.Hit, Button.Left)),
    ).state;
    const p = armed.players[0];
    expect(p.spikeFrames).toBeGreaterThan(0);
    armed.ball = { x: p.x + 20, y: hitboxCentreY(p) + p.vy, vx: 0, vy: 0, isPowered: false };
    const result = step(armed, [inputOf(Button.Hit, Button.Left), NO_INPUT]);
    expect(result.events).toContainEqual(expect.objectContaining({ type: 'spike', side: 0 }));
    const aimed = spikeVelocity(p, { x: -1, up: false, down: false });
    expect(result.state.ball.vx).toBeCloseTo(aimed.vx);
  });

  it('spikes while standing on the post, aimed with the held direction', () => {
    const armed = run(
      perchedMatch(),
      1,
      rooster(() => inputOf(Button.Hit, Button.Left)),
    ).state;
    const p = armed.players[0];
    expect(p.isAirborne).toBe(false);
    expect(p.y).toBe(NEST_TOP_Y);
    expect(p.spikeFrames).toBeGreaterThan(0);
    armed.ball = { x: p.x + 20, y: hitboxCentreY(p) - 20, vx: 0, vy: 0, isPowered: false };
    const result = step(armed, [inputOf(Button.Hit, Button.Left), NO_INPUT]);
    expect(result.events).toContainEqual(expect.objectContaining({ type: 'spike', side: 0 }));
    const aimed = spikeVelocity(p, { x: -1, up: false, down: false });
    expect(result.state.ball.vx).toBeCloseTo(aimed.vx);
  });

  it('stays 6 s on the post, then hops down to its side and starts the cooldown', () => {
    const perched = perchedMatch();
    const { states: onPost } = run(perched, PERCH_FRAMES - 1, idle);
    expect(onPost.every((s) => perchOf(s, 0)?.stage === 'perched')).toBe(true);
    // Holding right through the hop changes nothing: input is ignored until it lands.
    const holdRight = rooster(() => inputOf(Button.Right, Button.Up));
    const hop = run(onPost.at(-1) ?? perched, 1 + spec.hopFrames, holdRight).states;
    expect(perchOf(hop[0] ?? perched, 0)?.stage).toBe('hop');
    const landed = hop.at(-1)?.players[0];
    expect(perchOf(hop.at(-1) ?? perched, 0)).toBeUndefined();
    expect(landed).toMatchObject({ x: NET_CENTER_X - spec.hopDistancePx, y: GROUND_Y });
    expect(landed?.isAirborne).toBe(false);
    for (const s of hop.slice(1, -1)) expect(s.players[0].x).toBeLessThan(NET_CENTER_X);
    // The cooldown was held the whole time and starts ticking on landing.
    expect(hop.at(-2)?.players[0].skillCooldownFrames).toBe(cooldownFramesOf(spec));
    expect(landed?.skillCooldownFrames).toBe(cooldownFramesOf(spec) - 1);
  });

  it('only counts the perch down in live play', () => {
    const state = perchedMatch();
    state.phase = { kind: 'point', framesLeft: 1000, scorer: 1 };
    const { state: after } = run(state, 100, idle);
    expect(perchOf(after, 0)).toMatchObject({ stage: 'perched', framesLeft: PERCH_FRAMES });
  });

  it('ends with the rally, wherever it was', () => {
    for (const frames of [4, spec.flapFrames + 10]) {
      const state = run(roosterMatch(), frames, pressSkillFirst).state;
      state.servingSide = 1;
      startRound(state);
      expect(perchOf(state, 0)).toBeUndefined();
      expect(state.players[0]).toMatchObject({ x: 110, y: GROUND_Y, isAirborne: false });
    }
  });

  it('stays frozen on the post under Stone Gaze while the timer runs, and hops once free', () => {
    const state = perchedMatch('snake');
    state.players[1].skillCooldownFrames = 0;
    const perch = perchOf(state, 0);
    if (perch) perch.framesLeft = 10;
    const snake = (i: number): readonly [InputFrame, InputFrame] => [
      NO_INPUT,
      i === 0 ? inputOf(Button.Skill) : NO_INPUT,
    ];
    const { states } = run(state, 90, snake);
    const stoneFrames = states[0]?.players[0].stoneFrames ?? 0;
    expect(stoneFrames).toBeGreaterThan(10);
    // Petrified: still on the post after its time ran out.
    for (const s of states.slice(0, stoneFrames - 1)) {
      expect(s.players[0]).toMatchObject({ x: NET_CENTER_X, y: NEST_TOP_Y });
      expect(perchOf(s, 0)?.stage).toBe('perched');
    }
    expect(perchOf(states[stoneFrames - 1] ?? state, 0)?.framesLeft).toBe(0);
    expect(perchOf(states[stoneFrames] ?? state, 0)?.stage).toBe('hop');
  });

  it('is never blown off the post by Storm Wind', () => {
    const state = perchedMatch('dragon');
    state.effects.push({ kind: 'stormWind', owner: 1, framesLeft: 200, dir: -1, accel: 0.13 });
    const { states } = run(state, 120, idle);
    for (const s of states) expect(s.players[0]).toMatchObject({ x: NET_CENTER_X, y: NEST_TOP_Y });
  });
});
