import { createMatch } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { createDesyncDetector } from './desync.ts';
import { TEST_CONFIG } from './test-support.ts';

const snapshot = createMatch(TEST_CONFIG);

describe('createDesyncDetector', () => {
  it('verifies a frame whichever side reports it first', () => {
    const detector = createDesyncDetector();
    detector.addRemote({ frame: 30, hash: 7 });
    expect(detector.verifiedFrame).toBe(-1);
    detector.addLocal({ frame: 30, hash: 7 }, snapshot);
    expect(detector.verifiedFrame).toBe(30);
    expect(detector.mismatch).toBeNull();
  });

  it('keeps the first mismatch and our state at that frame', () => {
    const detector = createDesyncDetector();
    detector.addLocal({ frame: 30, hash: 1 }, snapshot);
    detector.addRemote({ frame: 30, hash: 2 });
    detector.addLocal({ frame: 60, hash: 3 }, createMatch({ ...TEST_CONFIG, seed: 9 }));
    detector.addRemote({ frame: 60, hash: 4 });
    expect(detector.mismatch).toEqual({
      local: { frame: 30, hash: 1 },
      remote: { frame: 30, hash: 2 },
      snapshot,
    });
  });

  it('offers its newest checkpoint for sending', () => {
    const detector = createDesyncDetector();
    expect(detector.latestLocal).toBeNull();
    detector.addLocal({ frame: 30, hash: 1 }, snapshot);
    detector.addLocal({ frame: 60, hash: 2 }, snapshot);
    expect(detector.latestLocal).toEqual({ frame: 60, hash: 2 });
  });
});
