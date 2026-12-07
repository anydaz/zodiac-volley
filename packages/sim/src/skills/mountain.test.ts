import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { cloneState } from '../clone.ts';
import { BALL_RADIUS, GROUND_Y, NET_TOP_Y } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { floorYAt, floorYOf, netTopYOf } from '../systems/court.ts';
import { liveMatch } from '../test-support.ts';
import { secToFrames } from '../time.ts';
import type { SimState } from '../types.ts';
import { skillConditionMet } from './activation.ts';

const goatSkill = CHARACTERS.goat.skill;
if (goatSkill.id !== 'mountain') throw new Error('the Goat should have Mountain');
const spec = goatSkill;
const RISE_PX = (GROUND_Y - NET_TOP_Y) * spec.netHeightShare;
/** Frames from the skill press until the floor is fully up. */
const FULLY_UP_FRAMES = spec.windupFrames + spec.rampFrames + 1;

/**
 * A charged Goat on the left. The rally is paused in the serve countdown so the ball hangs
 * still while the ground moves (effects and players keep updating).
 */
function goatMatch(): SimState {
  const state = liveMatch('goat', 'ox');
  state.players[0].skillCooldownFrames = 0;
  return state;
}

type Run = { state: SimState; events: SimEvent[] };

function run(start: SimState, frames: number, goatInput: (i: number) => InputFrame): Run {
  let state = start;
  const events: SimEvent[] = [];
  for (let i = 0; i < frames; i++) {
    const result = step(state, [goatInput(i), NO_INPUT]);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

const pressSkillFirst = (i: number): InputFrame => (i === 0 ? inputOf(Button.Skill) : NO_INPUT);

/** Casts Mountain in live play, then freezes the ball in a long serve countdown. */
function castAndFreezeBall(state: SimState): SimState {
  const cast = run(state, 1, pressSkillFirst).state;
  cast.phase = { kind: 'serve', framesLeft: 100_000 };
  return cast;
}

describe('Mountain (Goat)', () => {
  it('can be used with the ball on either side', () => {
    const state = goatMatch();
    state.ball.x = 200;
    expect(skillConditionMet(state, 0)).toBe(true);
    state.ball.x = 600;
    expect(skillConditionMet(state, 0)).toBe(true);
  });

  it('raises the Goat’s floor and the net top by 30% of the net height, over the ramp', () => {
    const cast = castAndFreezeBall(goatMatch());
    const { state: midway } = run(cast, spec.windupFrames + spec.rampFrames / 2, () => NO_INPUT);
    const halfway = GROUND_Y - floorYOf(midway, 0);
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(RISE_PX);

    const { state, events } = run(cast, FULLY_UP_FRAMES, () => NO_INPUT);
    expect(RISE_PX).toBe(45);
    expect(floorYOf(state, 0)).toBe(GROUND_Y - RISE_PX);
    expect(netTopYOf(state)).toBe(NET_TOP_Y - RISE_PX);
    // The opponent's floor stays put.
    expect(floorYOf(state, 1)).toBe(GROUND_Y);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'skillFire', skill: 'mountain' }),
    );
  });

  it('carries a standing Goat up with the floor', () => {
    const { state } = run(castAndFreezeBall(goatMatch()), FULLY_UP_FRAMES, () => NO_INPUT);
    const goat = state.players[0];
    expect(goat.isAirborne).toBe(false);
    expect(goat.y).toBe(GROUND_Y - RISE_PX);
    expect(state.players[1].y).toBe(GROUND_Y);
  });

  it('lands a Goat that is in the air on the new, higher floor', () => {
    const cast = castAndFreezeBall(goatMatch());
    // Wait out the wind-up (the Goat can't move while casting), then jump as the ground rises.
    const { state } = run(cast, 120, (i) =>
      i === spec.windupFrames + 1 ? inputOf(Button.Up) : NO_INPUT,
    );
    const goat = state.players[0];
    expect(goat.isAirborne).toBe(false);
    expect(goat.y).toBe(GROUND_Y - RISE_PX);
  });

  it('stays up for its duration, then sinks back over the ramp', () => {
    const cast = castAndFreezeBall(goatMatch());
    const upUntil = spec.windupFrames + secToFrames(spec.durationSec);
    const stillUp = run(cast, upUntil - 1, () => NO_INPUT).state;
    expect(floorYOf(stillUp, 0)).toBe(GROUND_Y - RISE_PX);

    const sinking = run(stillUp, spec.rampFrames / 2 + 1, () => NO_INPUT).state;
    expect(floorYOf(sinking, 0)).toBeGreaterThan(GROUND_Y - RISE_PX);
    expect(floorYOf(sinking, 0)).toBeLessThan(GROUND_Y);

    const done = run(sinking, spec.rampFrames, () => NO_INPUT).state;
    expect(done.effects.some((e) => e.kind === 'mountain')).toBe(false);
    expect(floorYOf(done, 0)).toBe(GROUND_Y);
    expect(netTopYOf(done)).toBe(NET_TOP_Y);
    // The Goat rode it back down.
    expect(done.players[0].y).toBe(GROUND_Y);
  });

  it('scores on the raised floor, and on the opponent’s normal floor', () => {
    const up = run(castAndFreezeBall(goatMatch()), FULLY_UP_FRAMES, () => NO_INPUT).state;
    up.phase = { kind: 'play' };

    const onGoatSide = cloneState(up);
    onGoatSide.ball = {
      x: 300,
      y: GROUND_Y - RISE_PX - BALL_RADIUS - 2,
      vx: 0,
      vy: 4,
      isPowered: false,
    };
    const goatLands = step(onGoatSide, [NO_INPUT, NO_INPUT]).state;
    expect(goatLands.phase).toMatchObject({ kind: 'point', scorer: 1 });
    expect(goatLands.ball.y).toBe(GROUND_Y - RISE_PX - BALL_RADIUS);

    const onOpponentSide = cloneState(up);
    onOpponentSide.ball = {
      x: 500,
      y: GROUND_Y - RISE_PX - BALL_RADIUS - 2,
      vx: 0,
      vy: 4,
      isPowered: false,
    };
    const stillFlying = step(onOpponentSide, [NO_INPUT, NO_INPUT]).state;
    expect(stillFlying.phase.kind).toBe('play');
    expect(floorYAt(stillFlying, 500)).toBe(GROUND_Y);
  });

  it('bounces a ball off the raised net that would have cleared the normal one', () => {
    const up = run(castAndFreezeBall(goatMatch()), FULLY_UP_FRAMES, () => NO_INPUT).state;
    up.phase = { kind: 'play' };
    // Just above the normal net top, flying at the net from the opponent's side.
    up.ball = { x: 440, y: NET_TOP_Y - BALL_RADIUS - 5, vx: -10, vy: 0, isPowered: true };
    up.players[1].x = 700;
    let state = up;
    const events: SimEvent[] = [];
    for (let i = 0; i < 5; i++) {
      const result = step(state, [NO_INPUT, NO_INPUT]);
      state = result.state;
      events.push(...result.events);
    }
    expect(events).toContainEqual(expect.objectContaining({ type: 'bounce', surface: 'net' }));
    expect(state.ball.x).toBeGreaterThan(state.net.x);
  });

  it('ends with the rally', () => {
    const up = run(castAndFreezeBall(goatMatch()), FULLY_UP_FRAMES, () => NO_INPUT).state;
    startRound(up);
    expect(floorYOf(up, 0)).toBe(GROUND_Y);
    expect(up.players[0].y).toBe(GROUND_Y);
  });
});
