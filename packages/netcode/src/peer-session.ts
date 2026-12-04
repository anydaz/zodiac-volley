import type { InputFrame, MatchConfig, Side, SimEvent, SimState } from '@zodiac/sim';

import { DEFAULT_NET_CONFIG, type NetConfig } from './net-config.ts';
import { createRollbackSim, type AdvanceResult, type RollbackSim } from './rollback.ts';
import { createTimeSync, type TimeSync } from './time-sync.ts';
import type { InputMessage, Transport } from './transport.ts';

/**
 * Most inputs one message carries. Unacknowledged inputs can't outgrow the rollback window plus
 * input delay and a round trip, so this only bites after a long outage; the oldest go first.
 */
export const MAX_INPUTS_PER_MESSAGE = 64;

/** Weight of each new round-trip sample: lower = steadier ping, slower to react. */
const RTT_SMOOTHING = 0.125;

/** What a tick did with the present frame. */
export type TickOutcome =
  /** Stepped one frame. */
  | 'advanced'
  /** Held still: the remote's confirmed inputs are too far behind (P3.3). */
  | 'stalled'
  /** Held still on purpose: we run ahead of the remote, so it can catch up (P3.4). */
  | 'skipped'
  /** `poll`: exchanged messages only. */
  | 'idle';

export type TickResult = {
  /** Events of every frame simulated this tick, re-simulated ones included (see `AdvanceResult`). */
  readonly events: SimEvent[];
  readonly rollbackFrames: number;
  readonly outcome: TickOutcome;
};

export type PeerSessionOptions = {
  readonly config: MatchConfig;
  readonly localSide: Side;
  readonly transport: Transport;
  readonly net?: NetConfig;
};

/** One peer of an online match: rollback sim plus the message exchange with the other peer. */
export type PeerSession = {
  /**
   * One 60 Hz tick: takes in the remote's messages, rolls back if they disagree with what was
   * predicted, steps the present frame with `localInput` (unless stalled or skipping) and sends
   * our inputs. Call it exactly once per fixed step.
   */
  tick: (localInput: InputFrame) => TickResult;
  /** A tick that never steps the present (paused or finished): messages and rollbacks only. */
  poll: () => TickResult;
  /** The present state (may rest on predicted remote inputs). */
  readonly state: SimState;
  readonly sim: RollbackSim;
  readonly timeSync: TimeSync;
  /** Smoothed round-trip time in frames; 0 until the first echo returns. */
  readonly rttFrames: number;
};

const tickResult = (
  { events, rollbackFrames }: AdvanceResult,
  outcome: TickOutcome,
): TickResult => ({ events, rollbackFrames, outcome });

/** A peer session for the player on `localSide`, talking over `transport`. */
export function createPeerSession({
  config,
  localSide,
  transport,
  net = DEFAULT_NET_CONFIG,
}: PeerSessionOptions): PeerSession {
  const sim = createRollbackSim(config, localSide, net);
  const timeSync = createTimeSync(net);
  // Ticks so far, including stalled, skipped and polled ones: the session's own clock.
  let tickCount = 0;
  // Last frame of ours the remote has acknowledged, so we stop resending it.
  let remoteAckFrame = -1;
  let newestRemoteTick = -1;
  let newestRemoteTickReceivedAt = 0;
  let rttFrames = 0;
  let hasRtt = false;

  const onInput = (message: InputMessage): void => {
    remoteAckFrame = Math.max(remoteAckFrame, message.ackFrame);
    for (let i = 0; i < message.inputs.length; i++) {
      const input = message.inputs[i];
      if (input !== undefined) sim.addRemoteInput(message.startFrame + i, input);
    }
    if (message.echoTick >= 0) {
      const sample = tickCount - message.echoTick - message.echoHeldTicks;
      if (sample >= 0) {
        rttFrames = hasRtt ? rttFrames + (sample - rttFrames) * RTT_SMOOTHING : sample;
        hasRtt = true;
      }
    }
    // Only the newest message tells where the remote is now; a late one would drag it back.
    if (message.tick > newestRemoteTick) {
      newestRemoteTick = message.tick;
      newestRemoteTickReceivedAt = tickCount;
      timeSync.observe(sim.state.frame, message.frame, message.advantageFrames, rttFrames);
    }
  };

  const receive = (): void => {
    for (const message of transport.receive()) onInput(message);
  };

  const send = (): void => {
    const startFrame = remoteAckFrame + 1;
    const endFrame = Math.min(sim.local.latestFrame, startFrame + MAX_INPUTS_PER_MESSAGE - 1);
    const inputs: InputFrame[] = [];
    for (let frame = startFrame; frame <= endFrame; frame++) {
      const input = sim.local.get(frame);
      if (input === undefined) throw new Error(`Local input for frame ${frame} is missing`);
      inputs.push(input);
    }
    transport.send({
      type: 'input',
      startFrame,
      inputs,
      ackFrame: sim.remote.confirmedThrough,
      frame: sim.state.frame,
      advantageFrames: timeSync.localAdvantageFrames,
      tick: tickCount,
      echoTick: newestRemoteTick,
      echoHeldTicks: newestRemoteTick < 0 ? 0 : tickCount - newestRemoteTickReceivedAt,
    });
    tickCount += 1;
  };

  return {
    tick: (localInput) => {
      receive();
      let result: TickResult;
      if (timeSync.shouldSkip(tickCount)) {
        result = tickResult(sim.rollback(), 'skipped');
      } else {
        const advanced = sim.advance(localInput);
        result = tickResult(advanced, advanced.isStalled ? 'stalled' : 'advanced');
      }
      send();
      return result;
    },
    poll: () => {
      receive();
      const result = tickResult(sim.rollback(), 'idle');
      send();
      return result;
    },
    get state() {
      return sim.state;
    },
    sim,
    timeSync,
    get rttFrames() {
      return rttFrames;
    },
  };
}
