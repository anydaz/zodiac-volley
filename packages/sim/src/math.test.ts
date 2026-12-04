import { describe, expect, it } from 'vitest';

import { clamp, len, moveToward, sign } from './math.ts';

describe('len', () => {
  it('measures vector length', () => {
    expect(len(3, 4)).toBe(5);
    expect(len(-3, -4)).toBe(5);
    expect(len(0, 0)).toBe(0);
  });

  it('gives the correctly rounded result for awkward inputs', () => {
    // sqrt is exact-rounded by IEEE-754, so this value is the same on every engine.
    expect(len(1, 1)).toBe(Math.SQRT2);
    expect(len(0.1, 0.2)).toBe(Math.sqrt(0.1 * 0.1 + 0.2 * 0.2));
  });
});

describe('clamp', () => {
  it('limits values to the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it('lets min win when the range is inverted, like the prototype', () => {
    expect(clamp(5, 8, 2)).toBe(8);
  });
});

describe('sign', () => {
  it('returns -1, 0 or 1', () => {
    expect(sign(42)).toBe(1);
    expect(sign(-0.001)).toBe(-1);
    expect(sign(0)).toBe(0);
  });

  it('never returns -0 or NaN', () => {
    expect(Object.is(sign(-0), 0)).toBe(true);
    expect(sign(Number.NaN)).toBe(0);
  });
});

describe('moveToward', () => {
  it('steps toward the target by at most maxStep', () => {
    expect(moveToward(400, 200, 8.5)).toBe(391.5);
    expect(moveToward(200, 400, 8.5)).toBe(208.5);
  });

  it('lands exactly on the target instead of overshooting', () => {
    expect(moveToward(203, 200, 8.5)).toBe(200);
    expect(moveToward(200, 200, 8.5)).toBe(200);
  });
});
