import {
  createMatch,
  NO_INPUT,
  step,
  type FrameInputs,
  type InputFrame,
  type MatchConfig,
  type PerSide,
  type Side,
  type SimEvent,
  type SimState,
} from '@zodiac/sim';

import {
  createInputBuffer,
  createLocalInputBuffer,
  type AddInputResult,
  type InputBuffer,
  type LocalInputBuffer,
} from './input-buffer.ts';
import { DEFAULT_NET_CONFIG, type NetConfig } from './net-config.ts';
import { createSnapshotRing } from './snapshot-ring.ts';

/** What one `advance` call did. */
export type AdvanceResult = {
  /**
   * Events of every frame simulated by this call, in frame order: re-simulated frames first,
   * then the new one. Re-simulated frames repeat events already seen; the presenter drops them.
   */
  readonly events: SimEvent[];
  /** Frames re-simulated because a remote input arrived that differs from its prediction. */
  readonly rollbackFrames: number;
  /**
   * True if `advance` held the present still: stepping it would put the remote's last confirmed
   * input more than `maxRollbackFrames` behind (P3.3). The local input was not taken.
   */
  readonly isStalled: boolean;
};

/**
 * One peer's view of a two-player match: the local player's delayed inputs, the remote player's
 * inputs as they arrive, and the remote inputs predicted until then. Knows nothing about the
 * network; the peer session feeds it.
 */
export type RollbackSim = {
  /** The present: the state before frame `state.frame` is stepped. May rest on predictions. */
  readonly state: SimState;
  readonly localSide: Side;
  readonly local: LocalInputBuffer;
  readonly remote: InputBuffer;
  /** Last frame stepped with both real inputs (after pending rollbacks); -1 before any. */
  readonly confirmedFrame: number;
  /**
   * Records a remote input. If an already-simulated frame was predicted wrong, the next
   * `rollback` or `advance` restores that frame's snapshot and re-simulates to the present.
   */
  addRemoteInput: (frame: number, input: InputFrame) => AddInputResult;
  /** The present state if `frame` is the present, else its snapshot (throws if overwritten). */
  stateAt: (frame: number) => SimState;
  /**
   * The predicted state on the frame the next local input will apply to (present + input
   * delay), stepped with the local inputs already scheduled and the remote's predicted ones.
   * A CPU player must decide from this, not the present: acting on the present, its every
   * press lands `inputDelayFrames` late and it overshoots, turning back and forth.
   */
  projectedState: () => SimState;
  /** Re-simulates from the earliest misprediction, if any. */
  rollback: () => AdvanceResult;
  /**
   * Rolls back if needed, then schedules `localInput` (input delay applies) and steps a frame,
   * unless that would exceed the rollback window: then it stalls and drops `localInput`.
   */
  advance: (localInput: InputFrame) => AdvanceResult;
};

const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/**
 * A rollback simulation of the match `config` as seen by the player on `localSide`. With
 * `history` (each side's inputs from frame 0, as the server logged them), it resumes a match
 * after a reconnect (P4.6): the logs are replayed and the present moved as far as they allow.
 */
export function createRollbackSim(
  config: MatchConfig,
  localSide: Side,
  net: NetConfig = DEFAULT_NET_CONFIG,
  history: PerSide<readonly InputFrame[]> | null = null,
): RollbackSim {
  if (net.snapshotCount <= net.maxRollbackFrames) {
    throw new RangeError(
      `snapshotCount (${net.snapshotCount}) must exceed maxRollbackFrames (${net.maxRollbackFrames})`,
    );
  }
  let state = createMatch(config);
  const snapshots = createSnapshotRing(net.snapshotCount);
  const local = createLocalInputBuffer(net.inputDelayFrames);
  const remote = createInputBuffer();
  const remoteSide = otherSide(localSide);
  // The remote input each recent frame was simulated with, to spot mispredictions.
  const remoteUsed: InputFrame[] = new Array<InputFrame>(net.snapshotCount).fill(NO_INPUT);
  // Earliest simulated frame whose remote input turned out different; null when none.
  let rollbackFrom: number | null = null;

  const inputsFor = (frame: number): FrameInputs => {
    const localInput = local.get(frame);
    if (localInput === undefined) throw new Error(`Local input for frame ${frame} is missing`);
    const remoteInput = remote.predict(frame);
    return localSide === 0 ? [localInput, remoteInput] : [remoteInput, localInput];
  };

  const simulate = (events: SimEvent[]): void => {
    const inputs = inputsFor(state.frame);
    snapshots.save(state);
    remoteUsed[state.frame % remoteUsed.length] = inputs[remoteSide];
    const result = step(state, inputs);
    state = result.state;
    for (const event of result.events) events.push(event);
  };

  if (history !== null) {
    addHistory(local, history[localSide], 'local');
    addHistory(remote, history[remoteSide], 'remote');
    // Where the present would be had we never left: our next input lands on the frame after our
    // log. The remote's log can trail ours; don't run further ahead of it than a rollback can
    // reach (the stall rule), or a late remote input couldn't be corrected.
    const present = Math.min(
      local.latestFrame + 1 - local.delayFrames,
      remote.confirmedThrough + net.maxRollbackFrames,
    );
    const ignored: SimEvent[] = [];
    while (state.frame < present) simulate(ignored);
  }

  const rollbackInto = (events: SimEvent[]): number => {
    if (rollbackFrom === null) return 0;
    const present = state.frame;
    const depth = present - rollbackFrom;
    state = snapshots.load(rollbackFrom);
    rollbackFrom = null;
    while (state.frame < present) simulate(events);
    return depth;
  };

  return {
    get state() {
      return state;
    },
    localSide,
    local,
    remote,
    get confirmedFrame() {
      const confirmed = Math.min(remote.confirmedThrough, local.confirmedThrough, state.frame - 1);
      return rollbackFrom === null ? confirmed : Math.min(confirmed, rollbackFrom - 1);
    },
    addRemoteInput: (frame, input) => {
      const result = remote.add(frame, input);
      const isMispredicted =
        result === 'added' &&
        frame < state.frame &&
        remoteUsed[frame % remoteUsed.length] !== input;
      if (isMispredicted) rollbackFrom = Math.min(rollbackFrom ?? frame, frame);
      return result;
    },
    stateAt: (frame) => (frame === state.frame ? state : snapshots.load(frame)),
    projectedState: () => {
      let projected = state;
      // Pending rollbacks are applied at the next tick; until then the present is the best guess.
      for (let i = 0; i < local.delayFrames; i++) {
        projected = step(projected, inputsFor(projected.frame)).state;
      }
      return projected;
    },
    rollback: () => {
      const events: SimEvent[] = [];
      return { events, rollbackFrames: rollbackInto(events), isStalled: false };
    },
    advance: (localInput) => {
      const events: SimEvent[] = [];
      const rollbackFrames = rollbackInto(events);
      // Stepping frame F may later need re-simulating from the first unconfirmed remote frame.
      if (state.frame - remote.confirmedThrough > net.maxRollbackFrames) {
        return { events, rollbackFrames, isStalled: true };
      }
      // After a resume our logged inputs can already reach past the delay; those stand.
      if (local.get(state.frame + local.delayFrames) === undefined) {
        local.schedule(state.frame, localInput);
      }
      simulate(events);
      return { events, rollbackFrames, isStalled: false };
    },
  };
}

function addHistory(buffer: InputBuffer, log: readonly InputFrame[], whose: string): void {
  for (const [frame, input] of log.entries()) {
    const result = buffer.add(frame, input);
    if (result === 'conflict' || result === 'outOfRange') {
      throw new Error(`Resume: ${whose} input for frame ${frame} was ${result}`);
    }
  }
}
