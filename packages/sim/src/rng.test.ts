import { describe, expect, it } from 'vitest';

import {
  nextChance,
  nextFloat,
  nextInt,
  nextRange,
  nextUint32,
  seedRng,
  type RngOwner,
} from './rng.ts';

const UINT32_RANGE = 0x1_0000_0000;

const owner = (seed: number): RngOwner => ({ rng: seedRng(seed) });
const draws = (o: RngOwner, n: number): number[] => Array.from({ length: n }, () => nextUint32(o));

describe('seeded RNG (mulberry32)', () => {
  // From the reference mulberry32, run separately. If these change, every replay changes.
  it.each([
    [0, [1144304738, 1416247, 958946056, 627933444, 2007157716]],
    [0x5eed, [3049564378, 1229806541, 4088390650, 437054851, 1625275450]],
    [0xffffffff, [3850105811, 813802916, 3073704848, 4054706436, 3630262831]],
  ])('matches the reference sequence for seed %i', (seed, expected) => {
    expect(draws(owner(seed), 5)).toEqual(expected);
  });

  it('stays on the reference sequence over a long run', () => {
    const o = owner(1);
    draws(o, 9999);
    expect(nextUint32(o)).toBe(3236803683);
  });

  it('keeps its state a uint32', () => {
    const o = owner(0xffffffff);
    for (let i = 0; i < 1000; i++) {
      nextUint32(o);
      expect(Number.isInteger(o.rng) && o.rng >= 0 && o.rng < UINT32_RANGE).toBe(true);
    }
  });

  it('replays the same numbers after restoring a copied state (rollback)', () => {
    const o = owner(42);
    draws(o, 10);
    const snapshot = o.rng;
    const first = draws(o, 20);
    o.rng = snapshot;
    expect(draws(o, 20)).toEqual(first);
  });

  it('gives different seeds different sequences', () => {
    expect(draws(owner(1), 5)).not.toEqual(draws(owner(2), 5));
  });

  it('rejects seeds that are not uint32', () => {
    for (const bad of [-1, UINT32_RANGE, 1.5, Number.NaN])
      expect(() => seedRng(bad)).toThrow(RangeError);
  });
});

describe('derived draws', () => {
  it('keeps floats in [0, 1) and ranges in [min, max)', () => {
    const o = owner(7);
    for (let i = 0; i < 10_000; i++) {
      const f = nextFloat(o);
      expect(f >= 0 && f < 1).toBe(true);
      const r = nextRange(o, -0.6, 0.6);
      expect(r >= -0.6 && r < 0.6).toBe(true);
    }
  });

  it('spreads integers evenly over [0, n)', () => {
    const o = owner(99);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 40_000; i++) {
      const n = nextInt(o, 4);
      counts[n] = (counts[n] ?? 0) + 1;
    }
    for (const c of counts) {
      expect(c).toBeGreaterThan(9_500);
      expect(c).toBeLessThan(10_500);
    }
  });

  it('hits a chance at about its probability, and never or always at 0 and 1', () => {
    const o = owner(3);
    let hits = 0;
    for (let i = 0; i < 20_000; i++) if (nextChance(o, 0.25)) hits++;
    expect(hits).toBeGreaterThan(4_700);
    expect(hits).toBeLessThan(5_300);
    for (let i = 0; i < 1000; i++) {
      expect(nextChance(o, 0)).toBe(false);
      expect(nextChance(o, 1)).toBe(true);
    }
  });

  it('rejects an empty or fractional integer range', () => {
    const o = owner(1);
    for (const bad of [0, -3, 2.5]) expect(() => nextInt(o, bad)).toThrow(RangeError);
  });
});
