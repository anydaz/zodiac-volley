import { describe, expect, it } from 'vitest';

import { DEFAULT_NET_CONFIG } from './net-config.ts';

describe('DEFAULT_NET_CONFIG', () => {
  it('keeps enough snapshots to roll back the whole window', () => {
    expect(DEFAULT_NET_CONFIG.snapshotCount).toBeGreaterThan(DEFAULT_NET_CONFIG.maxRollbackFrames);
  });

  it('exchanges desync hashes every 30 frames', () => {
    expect(DEFAULT_NET_CONFIG.hashIntervalFrames).toBe(30);
  });
});
