export type DrainOutcome = 'drained' | 'timed-out';

/** How often to re-check the room count while draining. */
const POLL_MS = 250;

/**
 * Waits until `activeRoomCount()` reaches 0 or `timeoutMs` passes, whichever comes first. Used on
 * shutdown so running matches can finish before the server closes them.
 */
export function waitForRoomsToDrain(
  activeRoomCount: () => number,
  timeoutMs: number,
): Promise<DrainOutcome> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const check = (): void => {
      if (activeRoomCount() === 0) return resolve('drained');
      if (Date.now() - startedAt >= timeoutMs) return resolve('timed-out');
      setTimeout(check, Math.min(POLL_MS, timeoutMs - (Date.now() - startedAt)));
    };
    check();
  });
}
