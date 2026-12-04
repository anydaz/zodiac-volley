import { hashState, playCpuMatch, type MatchConfig } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { cpuInputSource, createOfflineMatch } from './offline-match';

const CONFIG: MatchConfig = { seed: 1234, characters: ['ox', 'dragon'], winScore: 3 };

describe('createOfflineMatch', () => {
  it('plays exactly like the headless CPU match for the same config', () => {
    const match = createOfflineMatch(CONFIG, [
      cpuInputSource(CONFIG.seed, 0),
      cpuInputSource(CONFIG.seed, 1),
    ]);
    while (match.state.phase.kind !== 'over' && match.state.frame < 100_000) match.step();

    const expected = playCpuMatch(CONFIG);
    expect(match.state.frame).toBe(expected.state.frame);
    expect(hashState(match.state)).toBe(expected.hash);
  });

  it('asks each side for input with the state before the step', () => {
    const seen: number[] = [];
    const match = createOfflineMatch(CONFIG, [
      (state) => {
        seen.push(state.frame);
        return 0;
      },
      () => 0,
    ]);
    match.step();
    match.step();
    expect(seen).toEqual([0, 1]);
    expect(match.state.frame).toBe(2);
  });

  it('returns the events of the frame it simulated', () => {
    const match = createOfflineMatch(CONFIG, [() => 0, () => 0]);
    const all = [];
    while (match.state.phase.kind === 'serve') all.push(...match.step());
    expect(all.map((e) => e.type)).toContain('rallyStart');
  });
});
