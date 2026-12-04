import { describe, expect, it } from 'vitest';

import { DEFAULT_NET_CONFIG } from './net-config.ts';
import { createTimeSync } from './time-sync.ts';

const observeMany = (
  sync: ReturnType<typeof createTimeSync>,
  times: number,
  localAhead: number,
  remoteAhead: number,
): void => {
  for (let i = 0; i < times; i++) sync.observe(100 + localAhead, 100, remoteAhead, 0);
};

describe('createTimeSync', () => {
  it('agrees on the average of both peers’ views', () => {
    const sync = createTimeSync(DEFAULT_NET_CONFIG);
    observeMany(sync, 200, 6, -2);
    expect(sync.localAdvantageFrames).toBeCloseTo(6);
    expect(sync.advantageFrames).toBeCloseTo(4);
  });

  it('allows for half a round trip of travel time', () => {
    const sync = createTimeSync(DEFAULT_NET_CONFIG);
    for (let i = 0; i < 200; i++) sync.observe(110, 100, 0, 20);
    expect(sync.localAdvantageFrames).toBeCloseTo(0);
  });

  it('skips one tick per interval while ahead', () => {
    const sync = createTimeSync(DEFAULT_NET_CONFIG);
    observeMany(sync, 200, 4, -4);
    const skipped: number[] = [];
    for (let tick = 0; tick < 50; tick++) if (sync.shouldSkip(tick)) skipped.push(tick);
    const interval = DEFAULT_NET_CONFIG.syncSkipIntervalFrames;
    expect(skipped).toEqual([0, interval, interval * 2]);
  });

  it('never skips within the tolerance or when behind', () => {
    const near = createTimeSync(DEFAULT_NET_CONFIG);
    observeMany(near, 200, 1, -1);
    const behind = createTimeSync(DEFAULT_NET_CONFIG);
    observeMany(behind, 200, -5, 5);
    for (let tick = 0; tick < 100; tick++) {
      expect(near.shouldSkip(tick)).toBe(false);
      expect(behind.shouldSkip(tick)).toBe(false);
    }
  });
});
