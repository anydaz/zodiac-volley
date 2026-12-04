import {
  createFakeNetwork,
  createPeerSession,
  DEFAULT_NET_CONFIG,
  type DesyncReport,
  type FakeNetwork,
  type FakeNetworkConditions,
  type NetConfig,
  type PeerSession,
} from '@zodiac/netcode';
import type { MatchConfig, SimEvent } from '@zodiac/sim';

import { STEP_MS } from './fixed-timestep';
import type { InputSource, OfflineMatch } from './offline-match';

/** A vs-CPU match played as two rollback peers in one tab, over a fake network (P3.6). */
export type NetTestMatch = OfflineMatch & {
  /** The peer on screen: the local player's side 0. */
  readonly local: PeerSession;
  /** The other "client": side 1, played by the CPU from its own predicted view. */
  readonly remote: PeerSession;
  readonly network: FakeNetwork;
};

export type NetTestCallbacks = {
  /** The peers' states differ. Called once; the match stands still afterwards. */
  readonly onDesync: (report: DesyncReport) => void;
};

/**
 * Runs both peers of an online match locally, so rollback can be tuned and felt without a
 * server: each step moves the fake network on by one frame, then ticks both peers. Only the
 * local peer's state is shown and its events presented.
 */
export function createNetTestMatch(
  config: MatchConfig,
  sources: { readonly local: InputSource; readonly remote: InputSource },
  conditions: FakeNetworkConditions,
  callbacks: NetTestCallbacks,
  net: NetConfig = DEFAULT_NET_CONFIG,
): NetTestMatch {
  const network = createFakeNetwork(conditions, config.seed);
  const [localTransport, remoteTransport] = network.transports;
  const local = createPeerSession({ config, localSide: 0, transport: localTransport, net });
  const remote = createPeerSession({ config, localSide: 1, transport: remoteTransport, net });
  let hasReportedDesync = false;
  let hasEnded = false;

  return {
    get state() {
      return local.state;
    },
    local,
    remote,
    network,
    step: () => {
      network.advance(STEP_MS);
      const result = local.tick(sources.local(local.state));
      // The CPU decides for the frame its press lands on (after input delay), or it overshoots
      // and dithers back and forth.
      remote.tick(sources.remote(remote.sim.projectedState()));
      if (local.desync !== null && !hasReportedDesync) {
        hasReportedDesync = true;
        callbacks.onDesync(local.desync);
      }
      // A predicted win can still be rolled back: the match ends only once it's confirmed.
      const events: SimEvent[] = result.events.filter((e) => e.type !== 'matchOver');
      const confirmed = local.sim.stateAt(local.sim.confirmedFrame + 1);
      if (!hasEnded && confirmed.phase.kind === 'over') {
        hasEnded = true;
        events.push({ type: 'matchOver', winner: confirmed.phase.winner, frame: confirmed.frame });
      }
      return events;
    },
  };
}
