import type { InputFrame, SimState } from '@zodiac/sim';

import type { Checkpoint } from './desync.ts';

/**
 * Sent by each peer every tick. Unreliable by design: every message repeats all inputs the other
 * side hasn't acknowledged, so a lost or reordered one costs nothing but latency.
 */
export type InputMessage = {
  readonly type: 'input';
  /** Frame of `inputs[0]`. */
  readonly startFrame: number;
  /** The sender's own inputs for `startFrame`, `startFrame + 1`, … */
  readonly inputs: readonly InputFrame[];
  /** Last frame through which the sender has all of the receiver's inputs; -1 for none. */
  readonly ackFrame: number;
  /** The sender's present frame, for time sync (P3.4). */
  readonly frame: number;
  /** How many frames the sender thinks it's ahead of the receiver (smoothed), for time sync. */
  readonly advantageFrames: number;
  /** The sender's tick count when it sent this; echoed back to measure round-trip time. */
  readonly tick: number;
  /** The newest `tick` the sender has received from the receiver; -1 for none. */
  readonly echoTick: number;
  /** Ticks the sender held `echoTick` before sending it back, taken off the round trip. */
  readonly echoHeldTicks: number;
  /** The sender's newest state hash on a confirmed frame (P3.5); `null` before the first. */
  readonly checkpoint: Checkpoint | null;
};

/**
 * Sent a few times after a peer sees the hashes differ, so the other can log both states.
 * Only ever sent once the match is already lost to the desync.
 */
export type DesyncMessage = {
  readonly type: 'desync';
  /** The checkpoint frame that differs. */
  readonly frame: number;
  /** The sender's state at `frame`. */
  readonly snapshot: SimState;
};

/** Everything peers send each other. */
export type NetMessage = InputMessage | DesyncMessage;

/**
 * How a peer session reaches the other peer. `FakeTransport` (tests, P3.6) and the online
 * transport (client, P4.9) implement it; the session never knows which.
 */
export interface Transport {
  /** Queues `message` for the other peer. It may be lost, duplicated, delayed or reordered. */
  send(message: NetMessage): void;
  /** Messages that have arrived since the last call, oldest first. */
  receive(): NetMessage[];
}
