/** Fixed simulation rate. The sim counts frames, never seconds. */
export const FRAMES_PER_SECOND = 60;

/** Converts a duration from a data table into whole frames (rounded to nearest). */
export function secToFrames(seconds: number): number {
  return Math.round(seconds * FRAMES_PER_SECOND);
}
