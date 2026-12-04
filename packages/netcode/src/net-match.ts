import {
  cpuInput,
  createCpuBrain,
  FRAMES_PER_SECOND,
  hashState,
  type MatchConfig,
} from '@zodiac/sim';

import type { DesyncReport } from './desync.ts';
import { createFakeNetwork, type FakeNetworkConditions } from './fake-transport.ts';
import { DEFAULT_NET_CONFIG, type NetConfig } from './net-config.ts';
import { createPeerSession, type PeerSession, type PeerStats } from './peer-session.ts';

const TICK_MS = 1000 / FRAMES_PER_SECOND;
/** Ticks allowed for the last inputs to cross the network after both peers stop stepping. */
const SETTLE_TICKS = 600;

export type NetMatchResult = {
  /** Frame both peers' final hashes were taken on: the last frame both have fully confirmed. */
  readonly frame: number;
  /** Each peer's hash of its state at `frame`. Equal unless the match desynced. */
  readonly hashes: readonly [number, number];
  readonly isOver: boolean;
  /** The first desync either peer saw, or `null`. */
  readonly desync: DesyncReport | null;
  readonly stats: readonly [PeerStats, PeerStats];
};

/**
 * Plays a CPU-vs-CPU match headless as two rollback peers over a fake network (P3.8): each CPU
 * decides from its own peer's predicted state, projected to when its press will apply. Runs until both
 * peers see the match over (or `maxFrames`), lets the network settle, and hashes both states on
 * the last frame both have confirmed.
 */
export function playNetMatch(
  config: MatchConfig,
  conditions: FakeNetworkConditions,
  networkSeed: number,
  net: NetConfig = DEFAULT_NET_CONFIG,
  maxFrames = 216_000,
): NetMatchResult {
  const network = createFakeNetwork(conditions, networkSeed);
  const peers = ([0, 1] as const).map((side) => ({
    session: createPeerSession({
      config,
      localSide: side,
      transport: network.transports[side],
      net,
    }),
    brain: createCpuBrain(config.seed, side),
    side,
  }));
  const [a, b] = peers;
  if (a === undefined || b === undefined) throw new Error('unreachable: two peers');
  const desyncOf = (): DesyncReport | null => a.session.desync ?? b.session.desync;
  const isDone = (s: PeerSession): boolean =>
    s.state.phase.kind === 'over' || s.state.frame >= maxFrames;

  while (!(isDone(a.session) && isDone(b.session)) && desyncOf() === null) {
    network.advance(TICK_MS);
    for (const peer of peers) {
      if (isDone(peer.session)) peer.session.poll();
      else peer.session.tick(cpuInput(peer.session.sim.projectedState(), peer.side, peer.brain));
    }
  }
  const isSettled = (s: PeerSession): boolean => s.sim.confirmedFrame === s.state.frame - 1;
  for (let i = 0; i < SETTLE_TICKS && !(isSettled(a.session) && isSettled(b.session)); i++) {
    network.advance(TICK_MS);
    a.session.poll();
    b.session.poll();
  }

  const frame = Math.min(a.session.sim.confirmedFrame, b.session.sim.confirmedFrame) + 1;
  const finalA = a.session.sim.stateAt(frame);
  return {
    frame,
    hashes: [hashState(finalA), hashState(b.session.sim.stateAt(frame))],
    isOver: finalA.phase.kind === 'over',
    desync: desyncOf(),
    stats: [a.session.stats, b.session.stats],
  };
}
