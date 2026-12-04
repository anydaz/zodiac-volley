import type { FakeNetworkConditions } from '@zodiac/netcode';

/** The URL parameter that turns vs-CPU matches into a rollback test over a fake network. */
export const FAKE_NET_PARAM = 'fakenet';

/**
 * Reads `?fakenet=rtt[,jitter[,loss%[,dup%]]]` (ms, ms, percent, percent), e.g.
 * `?fakenet=150,10,5`: 150 ms round trip, ±10 ms jitter, 5% loss. A bare `?fakenet` means
 * 150 ms and 5% loss, the Phase 3 target. `null` when absent or malformed.
 */
export function parseFakeNetFlag(search: string): FakeNetworkConditions | null {
  const value = new URLSearchParams(search).get(FAKE_NET_PARAM);
  if (value === null) return null;
  const parts = value === '' ? ['150', '0', '5'] : value.split(',');
  if (parts.length > 4) return null;
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const [rttMs = 150, jitterMs = 0, lossPercent = 0, duplicatePercent = 0] = numbers;
  if (lossPercent > 100 || duplicatePercent > 100) return null;
  return {
    delayMs: rttMs / 2,
    jitterMs,
    lossRate: lossPercent / 100,
    duplicateRate: duplicatePercent / 100,
  };
}
