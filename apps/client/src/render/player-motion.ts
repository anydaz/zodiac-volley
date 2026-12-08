import { horizontalOf, perchOf, type PlayerState, type Side, type SimState } from '@zodiac/sim';

/** 1 = facing right (the left player looks at the net), -1 = facing left. */
export const facingOf = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/**
 * Running = steering on the ground under your own control (drives run art and bob). A perched
 * Rooster can't run: left and right do nothing on the post.
 */
export function isRunning(p: PlayerState, state: SimState): boolean {
  return (
    !p.isAirborne &&
    p.dive === null &&
    p.stoneFrames === 0 &&
    p.castFrames === 0 &&
    state.phase.kind !== 'over' &&
    horizontalOf(p.prevInput) !== 0 &&
    perchOf(state, p.side) === undefined
  );
}
