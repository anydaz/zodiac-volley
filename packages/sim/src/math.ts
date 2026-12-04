/**
 * Deterministic maths for the sim. `+ - * /` and `Math.sqrt` are correctly rounded by IEEE-754,
 * so they give identical results on every engine; trig, `Math.hypot`, `Math.pow` and `**` are
 * not guaranteed to, and are banned here by ESLint.
 */

export type Sign = -1 | 0 | 1;

/** Length of the vector (dx, dy). Replaces `Math.hypot`. */
export function len(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Limits `value` to [min, max]. If `min > max` (a court squeezed by the moving net), `min` wins,
 * exactly like the prototype's `Math.max(min, Math.min(max, value))`.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** -1, 0 or 1. Unlike `Math.sign`, never returns -0 or NaN, which would change state hashes. */
export function sign(value: number): Sign {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

/** Moves `current` toward `target` by at most `maxStep` (≥ 0), without overshooting. */
export function moveToward(current: number, target: number, maxStep: number): number {
  return current + clamp(target - current, -maxStep, maxStep);
}
