import { describe, expect, it } from 'vitest';

import { liveMatch } from '../test-support.ts';
import {
  ballAccelXOf,
  countDownEffects,
  endEffectsOnLanding,
  gravityScaleOf,
  netPullOf,
} from '../systems/effects.ts';
import { cooldownFramesOf, fireSkill, skillOf, tryActivateSkill } from './activation.ts';

describe('skill activation', () => {
  it('starts every match with the skill half charged', () => {
    const state = liveMatch('ox', 'snake');
    expect(state.players[0].skillCooldownFrames).toBe(900);
    expect(state.players[1].skillCooldownFrames).toBe(750);
  });

  it('only activates in live play, when cooled down, free and not already casting', () => {
    const state = liveMatch('dragon', 'snake');
    const dragon = state.players[0];
    expect(tryActivateSkill(state, 0)).toBe(false); // still cooling down
    dragon.skillCooldownFrames = 0;
    dragon.stoneFrames = 5;
    expect(tryActivateSkill(state, 0)).toBe(false);
    dragon.stoneFrames = 0;
    state.phase = { kind: 'serve', framesLeft: 10 };
    expect(tryActivateSkill(state, 0)).toBe(false);
    state.phase = { kind: 'play' };
    expect(tryActivateSkill(state, 0)).toBe(true);
    expect(dragon.skillCooldownFrames).toBe(cooldownFramesOf(skillOf(dragon)));
  });

  it('winds up first when the skill has a wind-up, then fires', () => {
    const state = liveMatch('ox', 'snake');
    state.players[0].skillCooldownFrames = 0;
    expect(tryActivateSkill(state, 0)).toBe(true);
    expect(state.players[0].castFrames).toBe(18);
    expect(state.effects).toEqual([]);
    fireSkill(state, 0);
    expect(state.effects.map((e) => e.kind)).toEqual(['plow']);
  });
});

describe('Plow the Field (Ox)', () => {
  it('pulls the net toward the Ox for 4 s', () => {
    const left = liveMatch('ox', 'snake');
    fireSkill(left, 0);
    expect(netPullOf(left)).toEqual({ targetX: 200, speed: 8.5 });
    expect(left.effects[0]).toMatchObject({ framesLeft: 240 });

    const right = liveMatch('snake', 'ox');
    fireSkill(right, 1);
    expect(netPullOf(right)).toEqual({ targetX: 600, speed: 8.5 });
  });

  it('replaces a running Plow instead of stacking', () => {
    const state = liveMatch('ox', 'ox');
    fireSkill(state, 0);
    fireSkill(state, 1);
    expect(state.effects).toHaveLength(1);
    expect(netPullOf(state)?.targetX).toBe(600);
  });

  it('counts down every frame and still applies on its last frame', () => {
    const state = liveMatch('ox', 'snake');
    fireSkill(state, 0);
    for (let i = 0; i < 239; i++) countDownEffects(state, 'everyFrame');
    expect(netPullOf(state)).not.toBeNull();
    countDownEffects(state, 'everyFrame');
    expect(state.effects).toEqual([]);
    countDownEffects(state, 'livePlay');
  });
});

describe('Stone Gaze (Snake)', () => {
  it('petrifies the opponent for 0.6 s and cancels their spike, dive and wind-up', () => {
    const state = liveMatch('snake', 'ox');
    const ox = state.players[1];
    ox.spikeFrames = 9;
    ox.dive = { framesLeft: 10, dir: 1 };
    ox.castFrames = 7;
    fireSkill(state, 0);
    expect(ox).toMatchObject({ stoneFrames: 36, spikeFrames: 0, dive: null, castFrames: 0 });
  });
});

describe('Moon Leap (Rabbit)', () => {
  it('needs the ground', () => {
    const state = liveMatch('rabbit', 'ox');
    state.players[0].skillCooldownFrames = 0;
    state.players[0].isAirborne = true;
    expect(tryActivateSkill(state, 0)).toBe(false);
  });

  it('jumps 1.2× higher with 0.8× gravity until landing', () => {
    const state = liveMatch('rabbit', 'ox');
    fireSkill(state, 0);
    expect(state.players[0].isAirborne).toBe(true);
    expect(state.players[0].vy).toBeCloseTo(-15.8 * 1.2, 12);
    expect(gravityScaleOf(state, 0)).toBe(0.8);
    expect(gravityScaleOf(state, 1)).toBe(1);
    endEffectsOnLanding(state, 1);
    expect(gravityScaleOf(state, 0)).toBe(0.8);
    endEffectsOnLanding(state, 0);
    expect(gravityScaleOf(state, 0)).toBe(1);
  });
});

describe('Storm Wind (Dragon)', () => {
  it('blows toward the opponent for 3 s of live play', () => {
    const left = liveMatch('dragon', 'ox');
    fireSkill(left, 0);
    expect(ballAccelXOf(left)).toBe(0.13);
    const right = liveMatch('ox', 'dragon');
    fireSkill(right, 1);
    expect(ballAccelXOf(right)).toBe(-0.13);

    countDownEffects(left, 'everyFrame');
    expect(left.effects[0]).toMatchObject({ framesLeft: 180 });
    for (let i = 0; i < 180; i++) countDownEffects(left, 'livePlay');
    expect(ballAccelXOf(left)).toBeNull();
  });
});
