import { describe, expect, it } from 'vitest';

import { shadowFrameIndex } from './shadow';

describe('shadowFrameIndex', () => {
  it('picks the frame drawn closest to the width (4, 6, 8… art px)', () => {
    expect(shadowFrameIndex(4, 21)).toBe(0);
    expect(shadowFrameIndex(6, 21)).toBe(1);
    expect(shadowFrameIndex(20.4, 21)).toBe(8);
    expect(shadowFrameIndex(44, 21)).toBe(20);
  });

  it('clamps to the sizes drawn', () => {
    expect(shadowFrameIndex(0, 21)).toBe(0);
    expect(shadowFrameIndex(90, 21)).toBe(20);
  });
});
