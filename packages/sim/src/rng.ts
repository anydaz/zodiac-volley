import type { RngState } from './types.ts';

/**
 * Seeded PRNG: mulberry32. Its whole state is one uint32 stored in `SimState.rng`, so cloning
 * the state for rollback also rewinds the random sequence. Only `Math.imul`, shifts and xor are
 * used, which are exact integer ops on every engine.
 *
 * Changing this algorithm or the order of draws changes every replay: regenerate the golden
 * replays in the same PR (docs/guidelines/simulation.md → Tests).
 */

/** Anything that owns an RNG stream: the match state, or later the CPU's own stream (P1.10). */
export type RngOwner = { rng: RngState };

const GOLDEN_GAMMA = 0x6d2b79f5;
const UINT32_RANGE = 0x1_0000_0000;

/** Initial RNG state for a uint32 seed. */
export function seedRng(seed: number): RngState {
  if (!Number.isInteger(seed) || seed < 0 || seed >= UINT32_RANGE) {
    throw new RangeError(`RNG seed must be a uint32, got ${seed}`);
  }
  return seed;
}

/** Next uint32 in [0, 2³²). Advances `owner.rng` (call it on a cloned state, never the caller's). */
export function nextUint32(owner: RngOwner): number {
  const s = (owner.rng + GOLDEN_GAMMA) >>> 0;
  owner.rng = s;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/** Next float in [0, 1). Exact: a uint32 divided by a power of two. */
export function nextFloat(owner: RngOwner): number {
  return nextUint32(owner) / UINT32_RANGE;
}

/** Next float in [min, max). */
export function nextRange(owner: RngOwner, min: number, max: number): number {
  return min + nextFloat(owner) * (max - min);
}

/** Next integer in [0, maxExclusive). */
export function nextInt(owner: RngOwner, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
    throw new RangeError(`nextInt needs an integer in [1, 2³²], got ${maxExclusive}`);
  }
  return Math.floor(nextFloat(owner) * maxExclusive);
}

/** True with probability `p` (0 = never, 1 = always). */
export function nextChance(owner: RngOwner, p: number): boolean {
  return nextFloat(owner) < p;
}
