import { FRAMES_PER_SECOND } from '@zodiac/sim';

/** Length of one simulation step: the sim always runs at 60 Hz. */
export const STEP_MS = 1000 / FRAMES_PER_SECOND;

/**
 * Most time one animation frame may add. A background tab or a debugger pause then resumes
 * where it left off instead of fast-forwarding the game (frontend.md → Game loop).
 */
export const MAX_ELAPSED_MS = 100;

// 1000 / 60 isn't exact in floating point: three frames of 16.67 ms must still be three steps.
const EPSILON_MS = 1e-6;

export type FixedTimestep = {
  /** Adds wall-clock time and returns how many fixed steps are now due. */
  advance: (elapsedMs: number) => number;
  /** Drops leftover time (after a pause, so the first frame back doesn't catch up). */
  reset: () => void;
};

/** Accumulator that turns variable frame times into whole fixed steps. */
export function createFixedTimestep(
  stepMs: number = STEP_MS,
  maxElapsedMs: number = MAX_ELAPSED_MS,
): FixedTimestep {
  let accumulatedMs = 0;
  return {
    advance: (elapsedMs) => {
      accumulatedMs += Math.min(Math.max(0, elapsedMs), maxElapsedMs);
      let steps = 0;
      while (accumulatedMs >= stepMs - EPSILON_MS) {
        accumulatedMs -= stepMs;
        steps += 1;
      }
      accumulatedMs = Math.max(0, accumulatedMs);
      return steps;
    },
    reset: () => {
      accumulatedMs = 0;
    },
  };
}
