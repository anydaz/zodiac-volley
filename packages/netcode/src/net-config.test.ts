import { describe, expect, it } from 'vitest';

import {
  DEFAULT_NET_CONFIG,
  inputDelayForPing,
  MAX_INPUT_DELAY_FRAMES,
  MIN_INPUT_DELAY_FRAMES,
} from './net-config.ts';

describe('DEFAULT_NET_CONFIG', () => {
  it('keeps enough snapshots to roll back the whole window', () => {
    expect(DEFAULT_NET_CONFIG.snapshotCount).toBeGreaterThan(DEFAULT_NET_CONFIG.maxRollbackFrames);
  });

  it('exchanges desync hashes every 30 frames', () => {
    expect(DEFAULT_NET_CONFIG.hashIntervalFrames).toBe(30);
  });
});

describe('inputDelayForPing', () => {
  it('uses the default delay until a ping was measured', () => {
    expect(inputDelayForPing([])).toBe(DEFAULT_NET_CONFIG.inputDelayFrames);
  });

  it('hides about one round trip of latency', () => {
    expect(inputDelayForPing([50, 50, 50, 50])).toBe(3);
  });

  it('sizes for the slower pings, so ordinary jitter is covered', () => {
    // Most pings are 3 frames' worth, but every other one spikes to 4.
    expect(inputDelayForPing([48, 50, 52, 70, 70, 70])).toBe(4);
  });

  it('stays within the minimum and maximum delay', () => {
    expect(inputDelayForPing([5, 6, 7])).toBe(MIN_INPUT_DELAY_FRAMES);
    expect(inputDelayForPing([400, 500, 600])).toBe(MAX_INPUT_DELAY_FRAMES);
  });
});
