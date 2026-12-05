import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForRoomsToDrain } from './drain.ts';

describe('waitForRoomsToDrain', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('finishes at once when no rooms are running', async () => {
    await expect(waitForRoomsToDrain(() => 0, 10_000)).resolves.toBe('drained');
  });

  it('waits for the last room to close', async () => {
    let rooms = 2;
    const drained = waitForRoomsToDrain(() => rooms, 10_000);
    await vi.advanceTimersByTimeAsync(1000);
    rooms = 1;
    await vi.advanceTimersByTimeAsync(1000);
    rooms = 0;
    await vi.advanceTimersByTimeAsync(300);
    await expect(drained).resolves.toBe('drained');
  });

  it('gives up after the timeout with rooms still running', async () => {
    const drained = waitForRoomsToDrain(() => 1, 5000);
    let outcome: string | undefined;
    void drained.then((o) => (outcome = o));
    await vi.advanceTimersByTimeAsync(4900);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(outcome).toBe('timed-out');
  });

  it('times out at once with a zero timeout', async () => {
    await expect(waitForRoomsToDrain(() => 3, 0)).resolves.toBe('timed-out');
  });
});
