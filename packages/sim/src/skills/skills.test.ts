import { describe, expect, it } from 'vitest';

import { NET_TOP_Y } from '../constants.ts';
import { liveMatch } from '../test-support.ts';
import { spikeVelocity } from '../systems/ball.ts';
import {
  ballAccelXOf,
  countDownEffects,
  holdsCooldownOf,
  jumpScaleOf,
  netPullOf,
  spikeBoostOf,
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
  it('works in the air too', () => {
    const state = liveMatch('rabbit', 'ox');
    state.players[0].skillCooldownFrames = 0;
    state.players[0].isAirborne = true;
    expect(tryActivateSkill(state, 0)).toBe(true);
  });

  it('is an 8 s buff that holds the cooldown, without jumping by itself', () => {
    const state = liveMatch('rabbit', 'ox');
    fireSkill(state, 0);
    expect(state.players[0]).toMatchObject({ isAirborne: false, vy: 0 });
    expect(state.effects).toEqual([
      {
        kind: 'moonLeap',
        owner: 0,
        framesLeft: 480,
        jumpScale: 1.2,
        spikeSpeedScale: 1.25,
        spikeDropBoost: 4,
        slamFromAboveNetPx: 0,
        slamDropPerPx: 0.06,
        slamMaxDrop: 8,
      },
    ]);
    expect(holdsCooldownOf(state, 0)).toBe(true);
    expect(holdsCooldownOf(state, 1)).toBe(false);
    for (let i = 0; i < 480; i++) countDownEffects(state, 'livePlay');
    expect(holdsCooldownOf(state, 0)).toBe(false);
  });

  it('makes the owner’s jumps 1.2× higher at take-off', () => {
    const state = liveMatch('rabbit', 'ox');
    expect(jumpScaleOf(state, 0)).toBe(1);
    fireSkill(state, 0);
    expect(jumpScaleOf(state, 0)).toBe(1.2);
    expect(jumpScaleOf(state, 1)).toBe(1);
  });

  it('makes the owner’s spikes faster and steeper', () => {
    const state = liveMatch('rabbit', 'ox');
    fireSkill(state, 0);
    state.ball.y = NET_TOP_Y;
    const boost = spikeBoostOf(state, 0);
    expect(boost).toEqual({ speedScale: 1.25, dropBoost: 4 });
    expect(spikeBoostOf(state, 1)).toEqual({ speedScale: 1, dropBoost: 0 });

    const rabbit = state.players[0];
    const aim = { x: 0, up: false, down: false } as const;
    const plain = spikeVelocity(rabbit, aim);
    const heavy = spikeVelocity(rabbit, aim, boost);
    expect(heavy.vx).toBeCloseTo(plain.vx * 1.25, 12);
    expect(heavy.vy).toBeCloseTo(plain.vy * 1.25 + 4, 12);
  });

  it('slams steeper the higher above the net, up to a cap', () => {
    const state = liveMatch('rabbit', 'ox');
    fireSkill(state, 0);
    const dropAt = (aboveNet: number): number => {
      state.ball.y = NET_TOP_Y - aboveNet;
      return spikeBoostOf(state, 0).dropBoost;
    };
    expect(dropAt(-30)).toBe(4);
    expect(dropAt(0)).toBe(4);
    expect(dropAt(70)).toBeCloseTo(4 + 70 * 0.06, 12);
    expect(dropAt(400)).toBe(12);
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
