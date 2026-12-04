import { describe, expect, it } from 'vitest';

import { parseFakeNetFlag } from './fake-net-flag';

describe('parseFakeNetFlag', () => {
  it('is off without the parameter', () => {
    expect(parseFakeNetFlag('')).toBeNull();
    expect(parseFakeNetFlag('?other=1')).toBeNull();
  });

  it('reads round trip, jitter, loss and duplication', () => {
    expect(parseFakeNetFlag('?fakenet=150,10,5,1')).toEqual({
      delayMs: 75,
      jitterMs: 10,
      lossRate: 0.05,
      duplicateRate: 0.01,
    });
  });

  it('fills in what is left out', () => {
    expect(parseFakeNetFlag('?fakenet=80')).toEqual({
      delayMs: 40,
      jitterMs: 0,
      lossRate: 0,
      duplicateRate: 0,
    });
  });

  it('defaults a bare flag to the Phase 3 target network', () => {
    expect(parseFakeNetFlag('?fakenet')).toEqual({
      delayMs: 75,
      jitterMs: 0,
      lossRate: 0.05,
      duplicateRate: 0,
    });
  });

  it('ignores malformed values', () => {
    expect(parseFakeNetFlag('?fakenet=abc')).toBeNull();
    expect(parseFakeNetFlag('?fakenet=100,-5')).toBeNull();
    expect(parseFakeNetFlag('?fakenet=100,0,120')).toBeNull();
    expect(parseFakeNetFlag('?fakenet=1,2,3,4,5')).toBeNull();
  });
});
