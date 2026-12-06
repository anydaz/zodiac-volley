/** A per-key limit: at most `limit` hits in any `windowMs`. */
export type RateLimiter = {
  /** Records a hit for `key`; false if the key is over its limit (the hit isn't counted). */
  hit: (key: string, nowMs: number) => boolean;
  /** Keys being tracked, for tests and memory checks. */
  readonly size: number;
};

/**
 * Sliding-window limiter keyed by IP (P4.8): room creation, joins and private-code lookups.
 * Old keys are dropped as they're touched and on a periodic sweep, so memory stays bounded by
 * the number of recently active keys.
 */
export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>();
  let lastSweepMs = 0;

  const sweep = (nowMs: number): void => {
    for (const [key, times] of hits) {
      if ((times.at(-1) ?? 0) <= nowMs - windowMs) hits.delete(key);
    }
    lastSweepMs = nowMs;
  };

  return {
    hit: (key, nowMs) => {
      if (nowMs - lastSweepMs > windowMs) sweep(nowMs);
      const recent = (hits.get(key) ?? []).filter((t) => t > nowMs - windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(nowMs);
      hits.set(key, recent);
      return true;
    },
    get size() {
      return hits.size;
    },
  };
}
