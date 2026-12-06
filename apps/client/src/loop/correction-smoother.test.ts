import { createMatch, type SimState } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import {
  CORRECTION_DECAY,
  createCorrectionSmoother,
  MAX_SMOOTHED_CORRECTION_PX,
} from './correction-smoother';

const base = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 });

/** `base` with side 1 at `x`. */
const withRemoteAt = (x: number): SimState => ({
  ...base,
  players: [base.players[0], { ...base.players[1], x }],
});

describe('createCorrectionSmoother', () => {
  it('draws the true state while nothing is corrected', () => {
    const smoother = createCorrectionSmoother(1);
    smoother.afterTick(base, base);
    expect(smoother.display(base)).toBe(base);
  });

  it('draws a corrected player where they were, then slides them to the true spot', () => {
    const smoother = createCorrectionSmoother(1);
    const predicted = withRemoteAt(600);
    const corrected = withRemoteAt(590);
    smoother.afterTick(predicted, corrected);
    expect(smoother.display(corrected).players[1].x).toBe(600);

    smoother.afterTick(corrected, corrected);
    expect(smoother.display(corrected).players[1].x).toBeCloseTo(590 + 10 * CORRECTION_DECAY);

    for (let i = 0; i < 30; i++) smoother.afterTick(corrected, corrected);
    expect(smoother.display(corrected)).toBe(corrected);
  });

  it('leaves the other player and the true state alone', () => {
    const smoother = createCorrectionSmoother(1);
    const corrected = withRemoteAt(590);
    smoother.afterTick(withRemoteAt(600), corrected);
    const drawn = smoother.display(corrected);
    expect(drawn.players[0]).toBe(corrected.players[0]);
    expect(corrected.players[1].x).toBe(590);
  });

  it('shows a teleport at once', () => {
    const smoother = createCorrectionSmoother(1);
    const corrected = withRemoteAt(400);
    smoother.afterTick(withRemoteAt(400 + MAX_SMOOTHED_CORRECTION_PX + 1), corrected);
    expect(smoother.display(corrected)).toBe(corrected);
  });
});
