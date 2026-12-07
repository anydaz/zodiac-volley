import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { GROUND_Y } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { len } from '../math.ts';
import { step } from '../step.ts';
import { feetRangeX } from '../systems/court.ts';
import { liveMatch } from '../test-support.ts';
import type { SimState } from '../types.ts';
import { skillConditionMet, tryActivateSkill } from './activation.ts';
import { planDash } from './blazing-dash.ts';

const horseSkill = CHARACTERS.horse.skill;
if (horseSkill.id !== 'blazingDash') throw new Error('the Horse should have Blazing Dash');
const spec = horseSkill;
const { radius } = physicsOf('horse');

/** A live match with a charged Horse on the left and the ball placed as given. */
function horseMatch(ball: SimState['ball']): SimState {
  const state = liveMatch('horse', 'ox');
  state.players[0].skillCooldownFrames = 0;
  state.ball = ball;
  return state;
}

type Run = { state: SimState; events: SimEvent[]; horseXs: number[] };

/** Steps `frames` frames; the Horse's input for each frame comes from `horseInput`. */
function run(start: SimState, frames: number, horseInput: (i: number) => InputFrame): Run {
  let state = start;
  const events: SimEvent[] = [];
  const horseXs: number[] = [];
  for (let i = 0; i < frames; i++) {
    const result = step(state, [horseInput(i), NO_INPUT]);
    state = result.state;
    events.push(...result.events);
    horseXs.push(state.players[0].x);
  }
  return { state, events, horseXs };
}

const pressSkillFirst = (i: number): InputFrame => (i === 0 ? inputOf(Button.Skill) : NO_INPUT);

describe('Blazing Dash (Horse)', () => {
  it('can only be used while the ball is on the Horse’s side', () => {
    const state = horseMatch({ x: 600, y: 200, vx: 0, vy: 0, isPowered: false });
    expect(skillConditionMet(state, 0)).toBe(false);
    expect(tryActivateSkill(state, 0)).toBe(false);
    state.ball.x = 200;
    expect(skillConditionMet(state, 0)).toBe(true);
    expect(tryActivateSkill(state, 0)).toBe(true);
    expect(state.players[0].castFrames).toBe(spec.windupFrames);
  });

  it('aims where the ball will be, no faster than the dash speed when that is enough', () => {
    const state = horseMatch({ x: 300, y: 120, vx: -3, vy: 0, isPowered: false });
    const plan = planDash(state, state.players[0], spec.dashSpeed);
    expect(len(plan.vx, plan.vy)).toBeLessThanOrEqual(spec.dashSpeed + 1e-9);
    // Up as well as across.
    expect(plan.vy).toBeLessThan(0);
    const horse = state.players[0];
    const end = { x: horse.x + plan.vx * plan.frames, y: horse.y + plan.vy * plan.frames };
    let { x, y, vy } = state.ball;
    for (let i = 0; i < plan.frames; i++) {
      vy += 0.42;
      x += state.ball.vx;
      y += vy;
    }
    expect(end.x).toBeCloseTo(x, 6);
    expect(end.y - radius).toBeCloseTo(y, 6);
  });

  it('winds up, then dashes through the air and meets the ball', () => {
    const start = horseMatch({ x: 330, y: 60, vx: -2, vy: -2, isPowered: false });
    const { events } = run(start, 70, pressSkillFirst);
    const fire = events.find((e) => e.type === 'skillFire');
    expect(fire).toMatchObject({ frame: start.frame + spec.windupFrames });
    const touch = events.find((e) => e.type === 'bump' && e.side === 0);
    expect(touch).toBeDefined();
  });

  it('never crosses the net, even for a ball heading into the other court', () => {
    const start = horseMatch({ x: 340, y: 150, vx: 9, vy: -4, isPowered: false });
    const max = feetRangeX(start, start.players[0]).max;
    const { horseXs } = run(start, 60, pressSkillFirst);
    expect(Math.max(...horseXs)).toBeLessThanOrEqual(max);
    expect(Math.max(...horseXs)).toBeCloseTo(max, 6);
  });

  it('reaches a ball that is about to land far away: it is never out of reach', () => {
    const state = horseMatch({ x: 40, y: GROUND_Y - 60, vx: 0, vy: 3, isPowered: false });
    state.players[0].x = 360;
    const plan = planDash(state, state.players[0], spec.dashSpeed);
    expect(len(plan.vx, plan.vy)).toBeGreaterThan(spec.dashSpeed);
    const horse = state.players[0];
    expect(horse.x + plan.vx * plan.frames).toBeCloseTo(40, 6);
  });

  it('spikes on touch when hit is pressed during the dash, even from the ground', () => {
    // A low ball: the dash runs along the sand.
    const start = horseMatch({ x: 120, y: GROUND_Y - 50, vx: 0, vy: -6, isPowered: false });
    start.players[0].x = 330;
    const presses = (i: number): InputFrame =>
      i === 0 ? inputOf(Button.Skill) : i === spec.windupFrames + 1 ? inputOf(Button.Hit) : 0;
    const { events, state } = run(start, 40, presses);
    const touch = events.find((e) => (e.type === 'bump' || e.type === 'spike') && e.side === 0);
    expect(touch?.type).toBe('spike');
    expect(state.players[0].isAirborne).toBe(false);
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
    });
    state.players[0].stoneFrames = 10;
    const x = state.players[0].x;
    expect(step(state, [NO_INPUT, NO_INPUT]).state.players[0].x).toBe(x);
  });
});
