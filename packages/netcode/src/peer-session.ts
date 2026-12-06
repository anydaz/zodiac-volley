import {
  FRAMES_PER_SECOND,
  hashState,
  type InputFrame,
  type MatchConfig,
  type PerSide,
  type Side,
  type SimEvent,
  type SimState,
} from '@zodiac/sim';

import { createDesyncDetector, type DesyncReport } from './desync.ts';
import { DEFAULT_NET_CONFIG, type NetConfig } from './net-config.ts';
import { createRollbackSim, type AdvanceResult, type RollbackSim } from './rollback.ts';
import { createTimeSync, type TimeSync } from './time-sync.ts';
import type { DesyncMessage, InputMessage, NetMessage, Transport } from './transport.ts';

/**
 * Most inputs one message carries. Unacknowledged inputs can't outgrow the rollback window plus
 * input delay and a round trip, so this only bites after a long outage; the oldest go first.
 */
export const MAX_INPUTS_PER_MESSAGE = 64;

/** Ticks a desynced peer keeps sending its snapshot, in case some copies are lost. */
export const DESYNC_RESEND_TICKS = 30;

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
  | 'idle'
  /** The peers' states differ (P3.5): the match can't go on. See `PeerSession.desync`. */
  | 'desynced';

export type TickResult = {
  /** Events of every frame simulated this tick, re-simulated ones included (see `AdvanceResult`). */
  readonly events: SimEvent[];
  readonly rollbackFrames: number;
  readonly outcome: TickOutcome;
};

/** How the connection is doing, for the debug overlay (P3.7) and later metrics (P6.2). */
export type PeerStats = {
  /** Smoothed round trip in ms; 0 until measured. */
  readonly pingMs: number;
  /** Frames re-simulated over the last second. */
  readonly rollbackFramesPerSecond: number;
  /** Deepest single rollback this match. */
  readonly maxRollbackFrames: number;
  /** Ticks held still because the remote's inputs were too far behind (P3.3). */
  readonly stalls: number;
  /** Ticks skipped by time sync (P3.4). */
  readonly skips: number;
  /** How far ahead of the remote we run (negative = behind), as both peers agree. */
  readonly advantageFrames: number;
};

export type PeerSessionOptions = {
  readonly config: MatchConfig;
  readonly localSide: Side;
  readonly transport: Transport;
  readonly net?: NetConfig;
  /**
   * Rejoining a running match (P4.6): every input the server logged, by side. The session
   * replays them and carries on from there.
   */
  readonly history?: PerSide<readonly InputFrame[]>;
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
  /** Newest checkpoint frame whose hash both peers agreed on; -1 before any. */
  readonly verifiedFrame: number;
  readonly stats: PeerStats;
  /**
   * Set once the peers' hashes differ: the session stops stepping and the caller should end the
   * match and log the report. Its `remoteSnapshot` fills in when the remote's copy arrives.
   */
  readonly desync: DesyncReport | null;
  /**
   * The remote rejoined with a fresh session (P4.6): its tick count restarted, so forget the
   * newest tick seen, or its messages would all look stale to time sync.
   */
  remoteRestarted: () => void;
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
  history,
}: PeerSessionOptions): PeerSession {
  const sim = createRollbackSim(config, localSide, net, history ?? null);
  const timeSync = createTimeSync(net);
  // Ticks so far, including stalled, skipped and polled ones: the session's own clock.
  let tickCount = 0;
  // Last frame of ours the remote has acknowledged, so we stop resending it.
  let remoteAckFrame = -1;
  let newestRemoteTick = -1;
  let newestRemoteTickReceivedAt = 0;
  let rttFrames = 0;
  let hasRtt = false;
  const detector = createDesyncDetector();
  // A resumed match checks from its first checkpoint still ahead (older states are gone).
  let nextCheckpointFrame =
    (Math.floor((sim.confirmedFrame + 1) / net.hashIntervalFrames) + 1) * net.hashIntervalFrames;
  let desync: DesyncReport | null = null;
  let desyncSendsLeft = DESYNC_RESEND_TICKS;
  // A remote snapshot that arrived before we noticed the mismatch ourselves.
  let earlyRemoteSnapshot: DesyncMessage | null = null;
  // Frames re-simulated in each of the last second's ticks, and their sum.
  const recentRollbacks: number[] = new Array<number>(FRAMES_PER_SECOND).fill(0);
  let recentRollbackSum = 0;
  let maxRollbackFrames = 0;
  let stalls = 0;
  let skips = 0;

  const count = (result: TickResult): void => {
    const slot = tickCount % recentRollbacks.length;
    recentRollbackSum += result.rollbackFrames - (recentRollbacks[slot] ?? 0);
    recentRollbacks[slot] = result.rollbackFrames;
    maxRollbackFrames = Math.max(maxRollbackFrames, result.rollbackFrames);
    if (result.outcome === 'stalled') stalls += 1;
    if (result.outcome === 'skipped') skips += 1;
  };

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
    if (message.checkpoint !== null) detector.addRemote(message.checkpoint);
    // Only the newest message tells where the remote is now; a late one would drag it back.
    if (message.tick > newestRemoteTick) {
      newestRemoteTick = message.tick;
      newestRemoteTickReceivedAt = tickCount;
      timeSync.observe(sim.state.frame, message.frame, message.advantageFrames, rttFrames);
    }
  };

  const onDesync = (message: DesyncMessage): void => {
    if (desync === null) earlyRemoteSnapshot = message;
    else if (message.frame === desync.frame) desync.remoteSnapshot = message.snapshot;
  };

  const receive = (): void => {
    for (const message of transport.receive()) handle(message);
  };

  const handle = (message: NetMessage): void => {
    switch (message.type) {
      case 'input':
        return onInput(message);
      case 'desync':
        return onDesync(message);
      default: {
        const unknown: never = message;
        throw new Error(`Unknown message: ${JSON.stringify(unknown)}`);
      }
    }
  };

  // Hashes every checkpoint frame whose inputs are all confirmed, then compares with the remote.
  const checkStates = (): void => {
    while (
      sim.confirmedFrame >= nextCheckpointFrame - 1 &&
      sim.state.frame >= nextCheckpointFrame
    ) {
      const snapshot = sim.stateAt(nextCheckpointFrame);
      detector.addLocal({ frame: nextCheckpointFrame, hash: hashState(snapshot) }, snapshot);
      nextCheckpointFrame += net.hashIntervalFrames;
    }
    const mismatch = detector.mismatch;
    if (mismatch === null || desync !== null) return;
    const logs = [sim.local.confirmedLog(), sim.remote.confirmedLog()] as const;
    desync = {
      frame: mismatch.local.frame,
      localHash: mismatch.local.hash,
      remoteHash: mismatch.remote.hash,
      localSnapshot: mismatch.snapshot,
      remoteSnapshot:
        earlyRemoteSnapshot?.frame === mismatch.local.frame ? earlyRemoteSnapshot.snapshot : null,
      inputLog: localSide === 0 ? [logs[0], logs[1]] : [logs[1], logs[0]],
    };
  };

  const sendDesync = (report: DesyncReport): void => {
    if (desyncSendsLeft <= 0) return;
    desyncSendsLeft -= 1;
    transport.send({ type: 'desync', frame: report.frame, snapshot: report.localSnapshot });
  };

  const desynced = (report: DesyncReport): TickResult => {
    receive();
    sendDesync(report);
    tickCount += 1;
    return { events: [], rollbackFrames: 0, outcome: 'desynced' };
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
      checkpoint: detector.latestLocal,
    });
    tickCount += 1;
  };

  const finish = (result: TickResult): TickResult => {
    count(result);
    checkStates();
    if (desync === null) {
      send();
      return result;
    }
    sendDesync(desync);
    tickCount += 1;
    return { ...result, outcome: 'desynced' };
  };

  return {
    tick: (localInput) => {
      if (desync !== null) return desynced(desync);
      receive();
      let result: TickResult;
      if (timeSync.shouldSkip(tickCount)) {
        result = tickResult(sim.rollback(), 'skipped');
      } else {
        const advanced = sim.advance(localInput);
        result = tickResult(advanced, advanced.isStalled ? 'stalled' : 'advanced');
      }
      return finish(result);
    },
    poll: () => {
      if (desync !== null) return desynced(desync);
      receive();
      return finish(tickResult(sim.rollback(), 'idle'));
    },
    get state() {
      return sim.state;
    },
    sim,
    timeSync,
    get rttFrames() {
      return rttFrames;
    },
    get verifiedFrame() {
      return detector.verifiedFrame;
    },
    get stats() {
      return {
        pingMs: (rttFrames * 1000) / FRAMES_PER_SECOND,
        rollbackFramesPerSecond: recentRollbackSum,
        maxRollbackFrames,
        stalls,
        skips,
        advantageFrames: timeSync.advantageFrames,
      };
    },
    get desync() {
      return desync;
    },
    remoteRestarted: () => {
      newestRemoteTick = -1;
      newestRemoteTickReceivedAt = tickCount;
    },
  };
}
