import { describe, expect, it } from 'vitest';

import { netStatsLines } from './net-stats-text';

const STATS = {
  pingMs: 149.6,
  rollbackFramesPerSecond: 42,
  maxRollbackFrames: 7,
  stalls: 3,
  skips: 1,
  advantageFrames: -0.25,
};

describe('netStatsLines', () => {
  it('shows ping, rollbacks, stalls and frame advantage', () => {
    expect(netStatsLines(STATS, null)).toEqual([
      'PING 150 MS',
      'ROLLBACK 42 F/S  MAX 7',
      'STALLS 3  SKIPS 1',
      'ADVANTAGE -0.3 F',
    ]);
  });

  it('adds the fake network’s conditions', () => {
    const conditions = { delayMs: 75, jitterMs: 10, lossRate: 0.05, duplicateRate: 0 };
    expect(netStatsLines(STATS, conditions).at(-1)).toBe('FAKE 150 MS +-10  LOSS 5%  DUP 0%');
  });
});
