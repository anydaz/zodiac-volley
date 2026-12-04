import {
  createMatch,
  NO_INPUT,
  step,
  type InputFrame,
  type MatchConfig,
  type Side,
  type SimState,
} from '@zodiac/sim';

/** A short match between two different animals, for tests. */
export const TEST_CONFIG: MatchConfig = { seed: 1234, characters: ['ox', 'rabbit'], winScore: 3 };

/**
 * A busy, repeatable input for `side` on `frame`: buttons change every few frames, so a
 * prediction is often wrong. Pure, so a test can rebuild the true inputs afterwards.
 */
export function scriptedInput(side: Side, frame: number): InputFrame {
  const block = Math.floor(frame / (5 + side * 2));
  const mixed = Math.imul(block ^ (side * 0x9e3779b9), 0x85ebca6b) >>> 0;
  return (mixed >>> 7) & 0b11_1111;
}

/**
 * The match as it really happened: both sides' true inputs every frame, with `delayFrames` of
 * input delay on both (inputs pressed on frame `f` apply on `f + delayFrames`).
 */
export function referenceState(config: MatchConfig, frames: number, delayFrames: number): SimState {
  const delayed = (side: Side, frame: number): InputFrame =>
    frame < delayFrames ? NO_INPUT : scriptedInput(side, frame - delayFrames);
  let state = createMatch(config);
  while (state.frame < frames) {
    state = step(state, [delayed(0, state.frame), delayed(1, state.frame)]).state;
  }
  return state;
}
