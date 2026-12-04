import { describe, expect, it } from 'vitest';

import { CHARACTER_IDS } from './characters/roster.ts';
import { hashState } from './hash.ts';
import { createMatch } from './match.ts';
import { nextInt, seedRng } from './rng.ts';
import { step } from './step.ts';
import type { FrameInputs, MatchConfig, SimState } from './types.ts';

const MATCHES = 1000;
const FRAMES_PER_MATCH = 1800; // 30 s: several rallies with skills and points
/** How often to also check that `step` left its input untouched (it's slower). */
const CLONE_CHECK_EVERY = 97;

/** A random match: seed, animals and button mashing all from `seed`. */
function randomMatch(seed: number): { config: MatchConfig; inputs: FrameInputs[] } {
  const rng = { rng: seedRng(seed) };
  const pick = () => CHARACTER_IDS[nextInt(rng, CHARACTER_IDS.length)] ?? 'ox';
  const config: MatchConfig = {
    seed: nextInt(rng, 0x1_0000_0000),
    characters: [pick(), pick()],
    winScore: 15,
  };
  const inputs: FrameInputs[] = [];
  let held: FrameInputs = [0, 0];
  for (let i = 0; i < FRAMES_PER_MATCH; i++) {
    if (nextInt(rng, 5) === 0) held = [nextInt(rng, 64), nextInt(rng, 64)];
    inputs.push(held);
  }
  return { config, inputs };
}

function play(config: MatchConfig, inputs: readonly FrameInputs[], checkClones: boolean): number {
  let state: SimState = createMatch(config);
  inputs.forEach((frameInputs, i) => {
    if (checkClones && i % CLONE_CHECK_EVERY === 0) {
      const before = hashState(state);
      const next = step(state, frameInputs).state;
      expect(hashState(state)).toBe(before);
      state = next;
    } else {
      state = step(state, frameInputs).state;
    }
  });
  return hashState(state);
}

describe('determinism fuzz', () => {
  it(`${MATCHES} random-input matches give identical hashes when run twice`, () => {
    const mismatches: number[] = [];
    for (let seed = 1; seed <= MATCHES; seed++) {
      const { config, inputs } = randomMatch(seed);
      if (play(config, inputs, true) !== play(config, inputs, false)) mismatches.push(seed);
    }
    expect(mismatches).toEqual([]);
  }, 60_000); // ~2 s locally, slower on CI runners
});
