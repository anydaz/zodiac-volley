import { describe, expect, it } from 'vitest';

import { FRAMES_PER_SECOND, secToFrames } from './time.ts';

describe('secToFrames', () => {
  it('converts seconds to frames at the fixed rate', () => {
    expect(FRAMES_PER_SECOND).toBe(60);
    expect(secToFrames(4)).toBe(240);
    expect(secToFrames(0.3)).toBe(18);
  });

  it('rounds durations that are not a whole number of frames', () => {
    expect(secToFrames(0.01)).toBe(1);
    expect(secToFrames(0.005)).toBe(0);
  });
});
