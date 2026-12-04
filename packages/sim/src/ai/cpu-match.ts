import { hashState } from '../hash.ts';
import { createMatch } from '../match.ts';
import { step } from '../step.ts';
import type { MatchConfig, SimState } from '../types.ts';
import { cpuInput, createCpuBrain } from './cpu.ts';

export type CpuMatchResult = {
  readonly state: SimState;
  readonly hash: number;
};

/**
 * Plays a whole CPU-vs-CPU match headless, until it's over or `maxFrames` pass. Same config =
 * same result on every machine: the Phase 1 "done" check compares this hash in Node and browser.
 */
export function playCpuMatch(config: MatchConfig, maxFrames = 216_000): CpuMatchResult {
  let state = createMatch(config);
  const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
  while (state.phase.kind !== 'over' && state.frame < maxFrames) {
    state = step(state, [cpuInput(state, 0, brains[0]), cpuInput(state, 1, brains[1])]).state;
  }
  return { state, hash: hashState(state) };
}
