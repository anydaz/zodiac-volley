import type { SimState } from '@zodiac/sim';

/** The last few states, by frame, in a fixed-size ring (no growth over a match). */
export type SnapshotRing = {
  /**
   * Keeps `state` as the snapshot of `state.frame` (the state before that frame is stepped).
   * Stored by reference: `step` never mutates its input, so a stepped-from state stays intact.
   */
  save: (state: SimState) => void;
  /** The snapshot of `frame`. Throws if it was never saved or has been overwritten. */
  load: (frame: number) => SimState;
  /** True if `load(frame)` would succeed. */
  has: (frame: number) => boolean;
  readonly capacity: number;
};

/** An empty ring holding up to `capacity` snapshots. */
export function createSnapshotRing(capacity: number): SnapshotRing {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError(`Snapshot capacity must be a positive integer, got ${capacity}`);
  }
  const slots: (SimState | undefined)[] = new Array<SimState | undefined>(capacity).fill(undefined);
  const has = (frame: number): boolean => slots[frame % capacity]?.frame === frame;

  return {
    save: (state) => {
      slots[state.frame % capacity] = state;
    },
    load: (frame) => {
      const state = slots[frame % capacity];
      if (state?.frame !== frame) {
        throw new Error(`No snapshot of frame ${frame} (the ring keeps ${capacity})`);
      }
      return state;
    },
    has,
    capacity,
  };
}
