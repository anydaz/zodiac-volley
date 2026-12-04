import type { NetConfig } from './net-config.ts';

/** Weight of each new sample in the running averages: lower = steadier, slower to react. */
const SMOOTHING = 0.1;

/**
 * Keeps two peers' clocks in step (P3.4). Each peer estimates how far ahead of the other it runs
 * and tells the other; averaging both views cancels out uneven one-way latency. The peer that is
 * ahead skips a tick now and then, which lets the other catch up without a visible hitch.
 *
 * A peer far ahead would otherwise predict more of the other's inputs, roll back deeper and stall
 * more often, while the one behind sees no rollbacks at all.
 */
export type TimeSync = {
  /**
   * Takes the timing of the newest message from the remote: its present frame when sent, its own
   * advantage estimate, and the round trip in frames. `localFrame` is our present frame now.
   */
  observe: (
    localFrame: number,
    remoteFrame: number,
    remoteAdvantageFrames: number,
    rttFrames: number,
  ) => void;
  /** How far ahead of the remote we think we run, from our side alone (smoothed). */
  readonly localAdvantageFrames: number;
  /** Agreed estimate of how far ahead we run (negative = behind). */
  readonly advantageFrames: number;
  /** True if tick `tick` should be skipped to let the remote catch up. Call once per tick. */
  shouldSkip: (tick: number) => boolean;
};

/** Time sync for one peer, with the tolerance and skip rate from `net`. */
export function createTimeSync(net: NetConfig): TimeSync {
  let localAdvantage = 0;
  let remoteAdvantage = 0;
  let lastSkipTick = -Infinity;
  const advantage = (): number => (localAdvantage - remoteAdvantage) / 2;

  return {
    observe: (localFrame, remoteFrame, remoteAdvantageFrames, rttFrames) => {
      // The remote has moved on by about half a round trip since it sent its frame.
      const sample = localFrame - (remoteFrame + rttFrames / 2);
      localAdvantage += (sample - localAdvantage) * SMOOTHING;
      remoteAdvantage += (remoteAdvantageFrames - remoteAdvantage) * SMOOTHING;
    },
    get localAdvantageFrames() {
      return localAdvantage;
    },
    get advantageFrames() {
      return advantage();
    },
    shouldSkip: (tick) => {
      const isAhead = advantage() > net.syncToleranceFrames;
      if (!isAhead || tick - lastSkipTick < net.syncSkipIntervalFrames) return false;
      lastSkipTick = tick;
      return true;
    },
  };
}
