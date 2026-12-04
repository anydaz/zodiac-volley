import { hashState, type MatchConfig, type SimEvent } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { createNetTestMatch } from './net-test-match';
import { cpuInputSource } from './offline-match';

const CONFIG: MatchConfig = { seed: 77, characters: ['snake', 'dragon'], winScore: 2 };
const BAD_NETWORK = { delayMs: 75, jitterMs: 10, lossRate: 0.05, duplicateRate: 0.02 };

describe('createNetTestMatch', () => {
  it('ends the match once, on the confirmed result, with both peers agreeing', () => {
    const onDesync = (): void => {
      throw new Error('desync');
    };
    const match = createNetTestMatch(
      CONFIG,
      { local: cpuInputSource(CONFIG.seed, 0), remote: cpuInputSource(CONFIG.seed, 1) },
      BAD_NETWORK,
      { onDesync },
    );
    const overs: SimEvent[] = [];
    for (let i = 0; i < 60_000 && overs.length === 0; i++) {
      overs.push(...match.step().filter((e) => e.type === 'matchOver'));
    }
    for (let i = 0; i < 120; i++) overs.push(...match.step().filter((e) => e.type === 'matchOver'));

    expect(overs).toHaveLength(1);
    const confirmed = match.local.sim.confirmedFrame;
    expect(confirmed).toBeGreaterThan(0);
    expect(match.local.verifiedFrame).toBeGreaterThan(0);
    const frame = Math.min(confirmed, match.remote.sim.confirmedFrame) + 1;
    expect(hashState(match.local.sim.stateAt(frame))).toBe(
      hashState(match.remote.sim.stateAt(frame)),
    );
  });
});
