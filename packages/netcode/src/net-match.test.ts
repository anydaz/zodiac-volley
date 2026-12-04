import { describe, expect, it } from 'vitest';

import { PERFECT_NETWORK } from './fake-transport.ts';
import { playNetMatch } from './net-match.ts';
import { TEST_CONFIG } from './test-support.ts';

// PLAN P3.8: both peers headless through FakeTransport; the final hashes must match.
const ROUND_TRIPS_MS = [0, 50, 150, 250];

describe('playNetMatch', () => {
  it.each(ROUND_TRIPS_MS)('ends in sync at %i ms round trip with 5%% loss', (rttMs) => {
    const conditions = { ...PERFECT_NETWORK, delayMs: rttMs / 2, jitterMs: 5, lossRate: 0.05 };
    const result = playNetMatch(TEST_CONFIG, conditions, rttMs + 1);

    expect(result.desync).toBeNull();
    expect(result.isOver).toBe(true);
    expect(result.hashes[0]).toBe(result.hashes[1]);
  });

  it('also survives duplicated and badly reordered messages', () => {
    const conditions = { delayMs: 60, jitterMs: 50, lossRate: 0.1, duplicateRate: 0.2 };
    const result = playNetMatch({ ...TEST_CONFIG, seed: 99 }, conditions, 7);

    expect(result.desync).toBeNull();
    expect(result.hashes[0]).toBe(result.hashes[1]);
  });

  it('rolls back under latency and never past the window', () => {
    const conditions = { ...PERFECT_NETWORK, delayMs: 125, lossRate: 0.05 };
    const result = playNetMatch(TEST_CONFIG, conditions, 3);
    for (const stats of result.stats) {
      expect(stats.maxRollbackFrames).toBeGreaterThan(0);
      expect(stats.maxRollbackFrames).toBeLessThanOrEqual(8);
    }
  });
});
