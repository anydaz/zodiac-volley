import type { MatchResult, Result, Seat } from '@zodiac/protocol';
import {
  createMatch,
  hashState,
  step,
  type InputFrame,
  type MatchConfig,
  type SimState,
} from '@zodiac/sim';

/** How the match ended by the rules, as the server's own simulation saw it. */
export type RefereeOutcome = {
  /** Frame of the first state with the match over (what clients report in `match:result`). */
  readonly frame: number;
  readonly winner: Seat;
  readonly score: readonly [number, number];
  /** `hashState` of that state; clients must report the same. */
  readonly hash: number;
};

/** Why an input packet was refused. Any of these from a real client is a bug or cheating. */
export type InputRejection =
  /** Starts after the end of the log: inputs in between were never sent. */
  | 'gap'
  /** Ends further behind the log than any honest resend can be. */
  | 'too-old'
  /** Reaches further past the room's clock than input delay and clock skew allow. */
  | 'too-far-ahead'
  /** Changes an input already logged. */
  | 'conflict';

export type RefereeLimits = {
  /** Frames a packet may reach past the room's expected frame. */
  readonly maxLeadFrames: number;
  /** Frames a packet may start behind the end of its log (the most inputs one packet carries). */
  readonly maxResendFrames: number;
};

export type MatchReferee = {
  /**
   * Logs `inputs` from `seat` starting at `startFrame`, then simulates every frame now known
   * for both seats. `expectedFrame` is where the room's clock says the match is.
   */
  addInputs: (
    seat: Seat,
    startFrame: number,
    inputs: readonly InputFrame[],
    expectedFrame: number,
  ) => Result<void, InputRejection>;
  /** Each seat's logged inputs from frame 0. */
  readonly logs: readonly [readonly InputFrame[], readonly InputFrame[]];
  /** Frames simulated so far (both seats' inputs known). */
  readonly frame: number;
  /** Score on the last simulated frame (for a match that ends early, by forfeit). */
  readonly score: readonly [number, number];
  /** Set once the simulated match is over; final. */
  readonly outcome: RefereeOutcome | null;
  /** Whether a client's end-of-match report agrees with the server; `pending` until it's over. */
  checkReport: (report: MatchResult) => 'agrees' | 'differs' | 'pending';
};

/**
 * The server's copy of the match (P4.4, P4.7): every input either player sent, replayed through
 * `@zodiac/sim` as soon as both seats' inputs for a frame are in. Running it as inputs arrive
 * instead of all at the end spreads the work out, so no room blocks the event loop on a long
 * replay, and the official result is ready the moment the last input lands.
 */
export function createMatchReferee(config: MatchConfig, limits: RefereeLimits): MatchReferee {
  const logs: [InputFrame[], InputFrame[]] = [[], []];
  let state: SimState = createMatch(config);
  let outcome: RefereeOutcome | null = null;

  const simulate = (): void => {
    while (outcome === null && state.frame < Math.min(logs[0].length, logs[1].length)) {
      const frame = state.frame;
      state = step(state, [logs[0][frame] ?? 0, logs[1][frame] ?? 0]).state;
      if (state.phase.kind === 'over') {
        outcome = {
          frame: state.frame,
          winner: state.phase.winner,
          score: [state.score[0], state.score[1]],
          hash: hashState(state),
        };
      }
    }
  };

  return {
    addInputs: (seat, startFrame, inputs, expectedFrame) => {
      const log = logs[seat];
      const endFrame = startFrame + inputs.length;
      if (startFrame > log.length) return { ok: false, error: 'gap' };
      if (endFrame < log.length - limits.maxResendFrames) return { ok: false, error: 'too-old' };
      if (endFrame - 1 > expectedFrame + limits.maxLeadFrames) {
        return { ok: false, error: 'too-far-ahead' };
      }
      for (const [i, input] of inputs.entries()) {
        const known = log[startFrame + i];
        if (known !== undefined && known !== input) return { ok: false, error: 'conflict' };
      }
      for (let frame = log.length; frame < endFrame; frame++) {
        log.push(inputs[frame - startFrame] ?? 0);
      }
      simulate();
      return { ok: true, value: undefined };
    },
    logs,
    get frame() {
      return state.frame;
    },
    get score() {
      return [state.score[0], state.score[1]] as const;
    },
    get outcome() {
      return outcome;
    },
    checkReport: (report) => {
      if (outcome === null) return 'pending';
      return report.frame === outcome.frame &&
        report.hash === outcome.hash &&
        report.winner === outcome.winner
        ? 'agrees'
        : 'differs';
    },
  };
}
