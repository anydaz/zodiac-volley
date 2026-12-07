import { describe, expect, it } from 'vitest';

import { GROUND_Y } from '../constants.ts';
import { Button, isHeld } from '../input.ts';
import { step } from '../step.ts';
import { liveMatch } from '../test-support.ts';
import type { SimState } from '../types.ts';
import { cpuInput, createCpuBrain, predictLandingX } from './cpu.ts';
import { playCpuMatch } from './cpu-match.ts';

describe('CPU brain', () => {
  it('has its own RNG stream per side, separate from the match', () => {
    const left = createCpuBrain(42, 0);
    const right = createCpuBrain(42, 1);
    expect(left.rng).not.toBe(right.rng);
    expect(left.rng).not.toBe(42);
    expect(createCpuBrain(42, 0)).toEqual(left);
  });

  it('never touches the match state, including its RNG', () => {
    const s = liveMatch('rabbit', 'dragon', 7);
    s.ball = { x: 200, y: 200, vx: 1, vy: 1, isPowered: false };
    const before = JSON.stringify(s);
    const brain = createCpuBrain(7, 0);
    for (let i = 0; i < 50; i++) cpuInput(s, 0, brain);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('CPU play', () => {
  it('runs to where the ball will come down on its side', () => {
    const s = liveMatch('snake', 'ox');
    s.ball = { x: 300, y: 100, vx: 0, vy: 0, isPowered: false };
    const landing = predictLandingX(s, GROUND_Y - 100);
    expect(landing).toBe(300);
    const brain = createCpuBrain(1, 0);
    expect(isHeld(cpuInput(s, 0, brain), Button.Right)).toBe(true);
  });

  it('presses hit and skill as fresh presses, never holding them', () => {
    let s: SimState = liveMatch('dragon', 'rabbit', 3);
    const brains = [createCpuBrain(3, 0), createCpuBrain(3, 1)] as const;
    for (let i = 0; i < 5000; i++) {
      const inputs = [cpuInput(s, 0, brains[0]), cpuInput(s, 1, brains[1])] as const;
      for (const side of [0, 1] as const) {
        const prev = s.players[side].prevInput;
        for (const b of [Button.Hit, Button.Skill]) {
          expect(isHeld(inputs[side], b) && isHeld(prev, b)).toBe(false);
        }
      }
      s = step(s, inputs).state;
    }
  });

  it('arms the Horse’s dash while a ball it can spike is still on the opponent’s side', () => {
    const pressesSkill = (ball: SimState['ball']): boolean => {
      const s = liveMatch('horse', 'ox');
      s.players[0].skillCooldownFrames = 0;
      s.ball = ball;
      const brain = { ...createCpuBrain(1, 0), goesForSpike: true };
      for (let i = 0; i < 200; i++) {
        if (isHeld(cpuInput(s, 0, brain), Button.Skill)) return true;
      }
      return false;
    };
    // Lobbed high over the net toward the Horse: a spike chance.
    expect(pressesSkill({ x: 520, y: 150, vx: -5, vy: -9, isPowered: false })).toBe(true);
    // Heading away from the Horse, or too low to spike when it comes over: no.
    expect(pressesSkill({ x: 520, y: 150, vx: 5, vy: -9, isPowered: false })).toBe(false);
    expect(pressesSkill({ x: 450, y: GROUND_Y - 80, vx: -6, vy: 0, isPowered: false })).toBe(false);
  });

  it('plays a whole match to a winner, with spikes and skills', () => {
    const { state } = playCpuMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 });
    expect(state.phase.kind).toBe('over');
    expect(Math.max(...state.score)).toBe(15);
  });

  it('plays the same match from the same seed, and a different one from another', () => {
    const config = { seed: 11, characters: ['rabbit', 'dragon'], winScore: 5 } as const;
    expect(playCpuMatch(config).hash).toBe(playCpuMatch(config).hash);
    expect(playCpuMatch({ ...config, seed: 12 }).hash).not.toBe(playCpuMatch(config).hash);
  });
});

describe('CPU wind prediction (P1.11)', () => {
  /** Ball dropped from rest near the left wall, under a wind of the given strength. */
  function windyDrop(accel: number | null): SimState {
    const s = liveMatch('ox', 'dragon');
    s.ball = { x: 100, y: 60, vx: 0, vy: 0, isPowered: false };
    if (accel !== null)
      s.effects.push({ kind: 'stormWind', owner: 0, framesLeft: 999, dir: 1, accel });
    return s;
  }

  it('uses the active wind’s own strength, not the Dragon roster value', () => {
    // The prototype always used CHARS[3].skill.accel (0.13), whatever wind was blowing.
    const level = GROUND_Y - 100;
    const calm = predictLandingX(windyDrop(null), level);
    const dragonWind = predictLandingX(windyDrop(0.13), level);
    const strongWind = predictLandingX(windyDrop(0.4), level);
    expect(dragonWind).toBeGreaterThan(calm);
    expect(strongWind).toBeGreaterThan(dragonWind);
  });

  it('predicts the same landing as an independent replay of the same physics', () => {
    const accel = 0.4;
    const level = GROUND_Y - 100;
    let x = 100;
    let y = 60;
    let vx = 0;
    let vy = 0;
    while (!(vy > 0 && y >= level)) {
      vy += 0.42;
      x += vx;
      y += vy;
      vx += accel;
    }
    expect(predictLandingX(windyDrop(accel), level)).toBe(x);
  });
});
