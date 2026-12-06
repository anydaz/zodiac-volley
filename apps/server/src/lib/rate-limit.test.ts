import { describe, expect, it } from 'vitest';

import { createRateLimiter } from './rate-limit.ts';

describe('rate limiter', () => {
  it('allows up to the limit per window, per key', () => {
    const limiter = createRateLimiter(3, 1000);
    expect([0, 10, 20, 30].map((t) => limiter.hit('a', t))).toEqual([true, true, true, false]);
    expect(limiter.hit('b', 30)).toBe(true);
  });

  it('lets hits back in as old ones leave the window', () => {
    const limiter = createRateLimiter(2, 1000);
    limiter.hit('a', 0);
    limiter.hit('a', 500);
    expect(limiter.hit('a', 999)).toBe(false);
    expect(limiter.hit('a', 1001)).toBe(true);
  });

  it('forgets idle keys', () => {
    const limiter = createRateLimiter(2, 1000);
    for (let i = 0; i < 100; i++) limiter.hit(`ip-${i}`, 0);
    limiter.hit('late', 5000);
    expect(limiter.size).toBe(1);
  });
});
