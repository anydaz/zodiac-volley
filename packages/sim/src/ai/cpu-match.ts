import { hashState } from '../hash.ts';
import { createMatch } from '../match.ts';
import { parseReplay } from '../replay.ts';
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

/** A recorded CPU match result (fixtures/cpu-matches.json). */
export type CpuMatchFixture = {
  readonly config: MatchConfig;
  readonly finalFrame: number;
  readonly hash: number;
};

/** Validates fixtures/cpu-matches.json (read by sim tests and the browser check). */
export function parseCpuMatchFixtures(data: unknown): CpuMatchFixture[] {
  if (!Array.isArray(data)) throw new Error('cpu-matches: expected a list');
  return data.map((entry: unknown, i) => {
    const e = entry as { config?: unknown; finalFrame?: unknown; hash?: unknown } | null;
    if (!e || !Number.isInteger(e.finalFrame) || !Number.isInteger(e.hash)) {
      throw new Error(`cpu-matches[${i}]: needs config, finalFrame and hash`);
    }
    // Reuse the replay validator for the config.
    const { config } = parseReplay({
      version: 1,
      config: e.config,
      inputs: [],
      finalFrame: 0,
      finalHash: 0,
    });
    return { config, finalFrame: e.finalFrame as number, hash: e.hash as number };
  });
}
