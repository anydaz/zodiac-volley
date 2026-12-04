import { horizontalOf, type PlayerState, type Side, type SimState } from '@zodiac/sim';

/** 1 = facing right (the left player looks at the net), -1 = facing left. */
export const facingOf = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/** Running = steering on the ground under your own control (drives run art and bob). */
export function isRunning(p: PlayerState, state: SimState): boolean {
  return (
    !p.isAirborne &&
    p.dive === null &&
    p.stoneFrames === 0 &&
    p.castFrames === 0 &&
    state.phase.kind !== 'over' &&
    horizontalOf(p.prevInput) !== 0
  );
}
