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
