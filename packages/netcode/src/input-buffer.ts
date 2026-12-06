import { NO_INPUT, type InputFrame } from '@zodiac/sim';

/**
 * Furthest past the confirmed frame a remote input may land. Anything further is a broken or
 * hostile peer: storing it would let one packet grow the buffer without bound.
 */
export const MAX_INPUT_LEAD_FRAMES = 255;

/** What `InputBuffer.add` did with an input. */
export type AddInputResult =
  /** First time this frame's input was seen. */
  | 'added'
  /** Already known with the same value (a redundant or duplicated packet). */
  | 'known'
  /** Already known with a different value: the first one is kept. */
  | 'conflict'
  /** Negative, fractional, or more than `MAX_INPUT_LEAD_FRAMES` past the confirmed frame. */
  | 'outOfRange';

/** One player's inputs by frame, as far as they are known. */
export type InputBuffer = {
  /** Records the input `frame` was played with. Inputs may arrive out of order. */
  add: (frame: number, input: InputFrame) => AddInputResult;
  /** The input for `frame`, or `undefined` if it hasn't arrived. */
  get: (frame: number) => InputFrame | undefined;
  /**
   * The known input for `frame`, else a prediction: the player keeps holding what they held on
   * the last confirmed frame (`NO_INPUT` before any).
   */
  predict: (frame: number) => InputFrame;
  /** Highest frame with every input up to it known; -1 while frame 0 is still missing. */
  readonly confirmedThrough: number;
  /** Highest frame with a known input, gaps or not; -1 when empty. */
  readonly latestFrame: number;
  /** Every confirmed input from frame 0 to `confirmedThrough`, for desync reports and replays. */
  confirmedLog: () => InputFrame[];
};

/** An empty buffer for one player. */
export function createInputBuffer(): InputBuffer {
  // Indexed by frame. Kept whole: the match's input log is needed for desync reports, and at
  // one small number per frame a long match is still only kilobytes.
  const inputs: (InputFrame | undefined)[] = [];
  let confirmedThrough = -1;
  let latestFrame = -1;

  return {
    add: (frame, input) => {
      if (
        !Number.isInteger(frame) ||
        frame < 0 ||
        frame > confirmedThrough + MAX_INPUT_LEAD_FRAMES
      ) {
        return 'outOfRange';
      }
      const known = inputs[frame];
      if (known !== undefined) return known === input ? 'known' : 'conflict';
      inputs[frame] = input;
      latestFrame = Math.max(latestFrame, frame);
      while (inputs[confirmedThrough + 1] !== undefined) confirmedThrough += 1;
      return 'added';
    },
    get: (frame) => inputs[frame],
    predict: (frame) => inputs[frame] ?? inputs[confirmedThrough] ?? NO_INPUT,
    get confirmedThrough() {
      return confirmedThrough;
    },
    get latestFrame() {
      return latestFrame;
    },
    confirmedLog: () => inputs.slice(0, confirmedThrough + 1) as InputFrame[],
  };
}

/** The local player's buffer: what they press now applies `delayFrames` later. */
export type LocalInputBuffer = InputBuffer & {
  /**
   * Records what the player holds while frame `frame` is the present: it applies on frame
   * `frame + delayFrames`. Returns that frame.
   */
  schedule: (frame: number, input: InputFrame) => number;
  readonly delayFrames: number;
};

/**
 * The local player's input buffer with input delay. The first `delayFrames` frames are played
 * with no buttons held, since nothing was pressed early enough to reach them.
 *
 * Delay trades input lag for fewer rollbacks: with `d` frames of delay, a remote peer gets each
 * input `d` frames before it's needed, so up to `d` frames of one-way latency cost nothing.
 *
 * `log` (our inputs from frame 0, when resuming a match) comes first and wins: it may have been
 * recorded with another delay, and the opponent has already played those inputs.
 */
export function createLocalInputBuffer(
  delayFrames: number,
  log: readonly InputFrame[] = [],
): LocalInputBuffer {
  if (!Number.isInteger(delayFrames) || delayFrames < 0) {
    throw new RangeError(`Input delay must be a whole number of frames ≥ 0, got ${delayFrames}`);
  }
  const buffer = createInputBuffer();
  for (const [frame, input] of log.entries()) buffer.add(frame, input);
  for (let frame = log.length; frame < delayFrames; frame++) buffer.add(frame, NO_INPUT);

  return {
    ...buffer,
    get confirmedThrough() {
      return buffer.confirmedThrough;
    },
    get latestFrame() {
      return buffer.latestFrame;
    },
    schedule: (frame, input) => {
      const target = frame + delayFrames;
      const result = buffer.add(target, input);
      if (result !== 'added') {
        throw new Error(`Local input for frame ${target} was already scheduled (${result})`);
      }
      return target;
    },
    delayFrames,
  };
}
