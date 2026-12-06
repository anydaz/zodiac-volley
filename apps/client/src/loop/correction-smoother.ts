import type { PlayerState, Side, SimState } from '@zodiac/sim';

/**
 * Share of a rollback correction still shown one frame later: higher = smoother but the
 * opponent is drawn off their true spot for longer. 0.8 hides 90% of a jump in 10 frames (170 ms).
 */
export const CORRECTION_DECAY = 0.8;

/** Corrections longer than this are teleports (a new rally, a reset) and are shown at once. */
export const MAX_SMOOTHED_CORRECTION_PX = 120;

/** Below this the leftover offset is dropped, so the drawing settles on the exact spot. */
const SETTLED_PX = 0.5;

export type CorrectionSmoother = {
  /**
   * After each tick: `before` is the state we had (and drew) for its frame, `corrected` the
   * same frame as the sim has it now. They differ when a late remote input rolled it back.
   */
  afterTick: (before: SimState, corrected: SimState) => void;
  /** `state` with the smoothed player drawn where the fading correction says. Read-only. */
  display: (state: SimState) => SimState;
};

/**
 * Hides rollback jumps of one player (the remote one) on screen. When a late input moves them,
 * they're drawn where they were and slide to their true spot over a few frames, instead of
 * snapping. Only drawing changes: the sim, hits and events keep the true positions.
 */
export function createCorrectionSmoother(side: Side): CorrectionSmoother {
  let offsetX = 0;
  let offsetY = 0;

  return {
    afterTick: (before, corrected) => {
      offsetX *= CORRECTION_DECAY;
      offsetY *= CORRECTION_DECAY;
      if (corrected !== before) {
        const was = before.players[side];
        const is = corrected.players[side];
        offsetX += was.x - is.x;
        offsetY += was.y - is.y;
      }
      if (Math.hypot(offsetX, offsetY) > MAX_SMOOTHED_CORRECTION_PX) {
        offsetX = 0;
        offsetY = 0;
      }
      if (Math.abs(offsetX) < SETTLED_PX) offsetX = 0;
      if (Math.abs(offsetY) < SETTLED_PX) offsetY = 0;
    },
    display: (state) => {
      if (offsetX === 0 && offsetY === 0) return state;
      const p = state.players[side];
      const drawn: PlayerState = { ...p, x: p.x + offsetX, y: p.y + offsetY };
      const players: SimState['players'] =
        side === 0 ? [drawn, state.players[1]] : [state.players[0], drawn];
      return { ...state, players };
    },
  };
}
