import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { GROUND_Y, NET_TOP_Y } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { len } from '../math.ts';
import { step } from '../step.ts';
import { spikeVelocity } from '../systems/ball.ts';
import { feetRangeX } from '../systems/court.ts';
import { isSkillArmed } from '../systems/effects.ts';
import { liveMatch } from '../test-support.ts';
import type { BallState, SimState } from '../types.ts';
import { cooldownFramesOf, skillConditionMet, tryActivateSkill } from './activation.ts';
import { planDash } from './blazing-dash.ts';

const horseSkill = CHARACTERS.horse.skill;
if (horseSkill.id !== 'blazingDash') throw new Error('the Horse should have Blazing Dash');
const spec = horseSkill;
const { radius } = physicsOf('horse');

/** A live match with a charged Horse on the left and the ball placed as given. */
function horseMatch(ball: BallState): SimState {
  const state = liveMatch('horse', 'ox');
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...ball };
  return state;
}

type Run = { state: SimState; events: SimEvent[]; horseXs: number[]; states: SimState[] };

/** Steps `frames` frames; the Horse's input for each frame comes from `horseInput`. */
function run(start: SimState, frames: number, horseInput: (i: number) => InputFrame): Run {
  let state = start;
  const events: SimEvent[] = [];
  const horseXs: number[] = [];
  const states: SimState[] = [];
  for (let i = 0; i < frames; i++) {
    const result = step(state, [horseInput(i), NO_INPUT]);
    state = result.state;
    events.push(...result.events);
    horseXs.push(state.players[0].x);
    states.push(state);
  }
  return { state, events, horseXs, states };
}

const pressSkillFirst = (i: number): InputFrame => (i === 0 ? inputOf(Button.Skill) : NO_INPUT);

/** The Horse's first touch of the ball in `events`. */
const firstTouch = (events: SimEvent[]) =>
  events.find((e) => (e.type === 'bump' || e.type === 'spike') && e.side === 0);

/** High on the Ox's side and heading over to the Horse, out of the Ox's reach. */
const INCOMING: BallState = { x: 560, y: 120, vx: -7, vy: -2, isPowered: false };

describe('Blazing Dash (Horse)', () => {
  it('can be used wherever the ball is', () => {
    const state = horseMatch(INCOMING);
    expect(skillConditionMet(state, 0)).toBe(true);
    state.ball.x = 200;
    expect(skillConditionMet(state, 0)).toBe(true);
  });

  it('winds up at once when the ball is already on the Horse’s side', () => {
    const state = horseMatch({ x: 200, y: 200, vx: 0, vy: 0, isPowered: false });
    expect(tryActivateSkill(state, 0)).toBe(true);
    expect(state.players[0].castFrames).toBe(spec.windupFrames);
    expect(isSkillArmed(state, 0)).toBe(false);
  });

  it('arms on the opponent’s side, then winds up the first frame the ball comes over', () => {
    const start = horseMatch(INCOMING);
    const { states, events } = run(start, 60, pressSkillFirst);
    const armed = states[0];
    expect(armed?.players[0]).toMatchObject({ castFrames: 0 });
    expect(armed?.players[0].skillCooldownFrames).toBe(cooldownFramesOf(spec) - 1);
    expect(armed && isSkillArmed(armed, 0)).toBe(true);

    const over = states.findIndex((s) => s.ball.x < s.net.x);
    expect(over).toBeGreaterThan(0);
    expect(states[over - 1]?.players[0].castFrames).toBe(0);
    expect(states[over + 1]?.players[0].castFrames).toBe(spec.windupFrames);
    expect(states[over + 1] && isSkillArmed(states[over + 1] as SimState, 0)).toBe(false);
    const fire = events.find((e) => e.type === 'skillFire');
    expect(fire?.frame).toBe(start.frame + over + 1 + spec.windupFrames);
    expect(firstTouch(events)?.type).toBe('spike');
  });

  it('is used up if the rally ends before the ball comes over', () => {
    const start = horseMatch({ x: 600, y: GROUND_Y - 40, vx: 0, vy: 4, isPowered: false });
    start.players[1].x = 760;
    const { state, events } = run(start, 200, pressSkillFirst);
    expect(events.some((e) => e.type === 'point')).toBe(true);
    expect(events.some((e) => e.type === 'roundStart')).toBe(true);
    expect(state.effects).toEqual([]);
    expect(events.some((e) => e.type === 'skillFire')).toBe(false);
    // The cooldown started on activation and keeps going.
    expect(state.players[0].skillCooldownFrames).toBeGreaterThan(0);
    expect(state.players[0].skillCooldownFrames).toBeLessThan(cooldownFramesOf(spec));
  });

  it('goes for a spike point, not the first point it could reach', () => {
    // Rising near the net: reachable within two frames, at spike height much later.
    const state = horseMatch({ x: 330, y: 380, vx: 0, vy: -12, isPowered: false });
    const horse = state.players[0];
    horse.x = 330;
    const plan = planDash(state, horse, spec);
    expect(plan.target).toBe('spike');
    expect(plan.frames).toBeGreaterThan(5);
    expect(len(plan.vx, plan.vy)).toBeLessThanOrEqual(spec.dashSpeed + 1e-9);
    // The whole hitbox ends at or above the net top, on the ball.
    const endFeetY = horse.y + plan.vy * plan.frames;
    expect(endFeetY).toBeLessThanOrEqual(NET_TOP_Y);
    let { y, vy } = state.ball;
    for (let i = 0; i < plan.frames; i++) {
      vy += 0.42;
      y += vy;
    }
    expect(endFeetY - radius).toBeCloseTo(y, 6);
  });

  it('goes for the peak of a ball that never gets to spike height', () => {
    const state = horseMatch({ x: 200, y: 400, vx: 0, vy: -6, isPowered: false });
    const horse = state.players[0];
    horse.x = 300;
    const plan = planDash(state, horse, spec);
    expect(plan.target).toBe('peak');
    const endBallY = horse.y + plan.vy * plan.frames - radius;
    let { y, vy } = state.ball;
    let peakY = y;
    for (let i = 0; i < 60; i++) {
      vy += 0.42;
      y += vy;
      peakY = Math.min(peakY, y);
    }
    expect(endBallY).toBeCloseTo(peakY, 6);
  });

  it('reaches a ball that is about to land far away: it is never out of reach', () => {
    const state = horseMatch({ x: 40, y: GROUND_Y - 60, vx: 0, vy: 3, isPowered: false });
    state.players[0].x = 360;
    const plan = planDash(state, state.players[0], spec);
    expect(plan.target).toBe('landing');
    expect(len(plan.vx, plan.vy)).toBeGreaterThan(spec.dashSpeed);
    const horse = state.players[0];
    expect(horse.x + plan.vx * plan.frames).toBeCloseTo(40, 6);
  });

  it('never crosses the net, even for a ball heading into the other court', () => {
    const start = horseMatch({ x: 340, y: 150, vx: 9, vy: -4, isPowered: false });
    const max = feetRangeX(start, start.players[0]).max;
    const { horseXs } = run(start, 60, pressSkillFirst);
    expect(Math.max(...horseXs)).toBeLessThanOrEqual(max);
    expect(Math.max(...horseXs)).toBeCloseTo(max, 6);
  });

  it('spikes on contact without a hit press, aimed with the held direction', () => {
    const start = horseMatch({ x: 120, y: GROUND_Y - 50, vx: 0, vy: -6, isPowered: false });
    start.players[0].x = 330;
    const holdRight = (i: number): InputFrame =>
      i === 0 ? inputOf(Button.Skill) : inputOf(Button.Right);
    const { events, states } = run(start, 40, holdRight);
    const touch = firstTouch(events);
    expect(touch?.type).toBe('spike');
    const after = states[(touch?.frame ?? 0) - start.frame] as SimState;
    const aimed = spikeVelocity(after.players[0], { x: 1, up: false, down: false });
    expect(after.ball.vx).toBeCloseTo(aimed.vx, 6);
  });

  it('keeps a hit pressed while armed or winding up, and carries it into the dash', () => {
    const start = horseMatch(INCOMING);
    const pressEarly = (i: number): InputFrame =>
      i === 0 ? inputOf(Button.Skill) : i === 2 ? inputOf(Button.Hit) : NO_INPUT;
    const { states } = run(start, 3, pressEarly);
    expect(states[2]?.effects).toEqual([{ kind: 'dashArmed', owner: 0, isHitBuffered: true }]);

    const windingUp = horseMatch({ x: 200, y: 100, vx: 0, vy: 0, isPowered: false });
    const pressInWindup = (i: number): InputFrame =>
      i === 0 ? inputOf(Button.Skill) : i === 3 ? inputOf(Button.Hit) : NO_INPUT;
    const fired = run(windingUp, spec.windupFrames + 1, pressInWindup).state;
    expect(fired.effects).toMatchObject([{ kind: 'blazingDash', isHitBuffered: true }]);
  });

  it('spikes on the first touch in the combo window with a buffered press, or bumps without', () => {
    const comboTouch = (isHitBuffered: boolean): SimEvent | undefined => {
      // The dash is over without a touch; the ball drops onto the Horse's head.
      const state = horseMatch({ x: 0, y: 0, vx: 0, vy: 0, isPowered: false });
      const horse = state.players[0];
      state.ball = { x: horse.x, y: horse.y - 2 * radius - 12, vx: 0, vy: 2, isPowered: false };
      state.effects.push({
        kind: 'blazingDash',
        owner: 0,
        framesLeft: spec.comboFrames - 1,
        comboFrames: spec.comboFrames,
        vx: 0,
        vy: 0,
        isHitBuffered,
      });
      return firstTouch(run(state, 10, () => NO_INPUT).events);
    };
    expect(comboTouch(true)?.type).toBe('spike');
    expect(comboTouch(false)?.type).toBe('bump');
  });

  it('keeps a combo spike armed just after the dash, then lets it go', () => {
    const state = horseMatch({ x: 200, y: 200, vx: 0, vy: 0, isPowered: false });
    state.effects.push({
      kind: 'blazingDash',
      owner: 0,
      framesLeft: spec.comboFrames,
      comboFrames: spec.comboFrames,
      vx: 0,
      vy: 0,
      isHitBuffered: false,
    });
    state.ball = { x: 60, y: -2000, vx: 0, vy: 0, isPowered: false };
    const after = step(state, [inputOf(Button.Hit), NO_INPUT]).state;
    expect(after.players[0]).toMatchObject({ isAirborne: false, dive: null });
    expect(after.players[0].spikeFrames).toBeGreaterThan(0);
    // Once the combo window is over, hit on the ground is a plain dive again.
    const { state: later } = run(after, spec.comboFrames + 20, () => NO_INPUT);
    expect(later.effects).toEqual([]);
    expect(later.players[0].spikeFrames).toBe(0);
  });

  it('does not move a petrified Horse', () => {
    const state = horseMatch({ x: 200, y: 100, vx: 0, vy: 0, isPowered: false });
    state.effects.push({
      kind: 'blazingDash',
      owner: 0,
      framesLeft: 30,
      comboFrames: 14,
      vx: -10,
      vy: 0,
      isHitBuffered: false,
    });
    state.players[0].stoneFrames = 10;
    const x = state.players[0].x;
    expect(step(state, [NO_INPUT, NO_INPUT]).state.players[0].x).toBe(x);
  });
});
