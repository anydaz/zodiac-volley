import {
  createPeerSession,
  DEFAULT_NET_CONFIG,
  type DesyncReport,
  type NetConfig,
  type PeerSession,
  type Transport,
} from '@zodiac/netcode';
import {
  hashState,
  type InputFrame,
  type MatchConfig,
  type PerSide,
  type Side,
  type SimEvent,
} from '@zodiac/sim';

import type { InputSource, OfflineMatch } from './offline-match';

/** What a client tells the server once its confirmed state shows the match over (P4.7). */
export type OverReport = { readonly frame: number; readonly hash: number; readonly winner: Side };

export type OnlineMatchSetup = {
  readonly config: MatchConfig;
  readonly localSide: Side;
  readonly transport: Transport;
  /** Every input the server logged, when rejoining a running match (P4.6). */
  readonly history: PerSide<readonly InputFrame[]> | null;
  readonly onOver: (report: OverReport) => void;
  readonly onDesync: (report: DesyncReport) => void;
  readonly net?: NetConfig;
};

/** A match against a player on another machine: our peer of the rollback session (P4.9). */
export type OnlineMatch = OfflineMatch & {
  readonly session: PeerSession;
  /** The opponent rejoined with a fresh session; see `PeerSession.remoteRestarted`. */
  opponentRestarted: () => void;
};

/**
 * Ticks our peer session with the local player's input. The match only counts as over once it
 * is over on confirmed inputs (a predicted win can still roll back); then the result goes to
 * the server, which has the final word, and the session keeps exchanging messages.
 */
export function createOnlineMatch(setup: OnlineMatchSetup, localInput: InputSource): OnlineMatch {
  const session = createPeerSession({
    config: setup.config,
    localSide: setup.localSide,
    transport: setup.transport,
    net: setup.net ?? DEFAULT_NET_CONFIG,
    ...(setup.history ? { history: setup.history } : {}),
  });
  let hasReportedOver = false;
  let hasReportedDesync = false;

  return {
    get state() {
      return session.state;
    },
    session,
    opponentRestarted: session.remoteRestarted,
    step: () => {
      const result = hasReportedOver ? session.poll() : session.tick(localInput(session.state));
      if (session.desync !== null && !hasReportedDesync) {
        hasReportedDesync = true;
        setup.onDesync(session.desync);
      }
      const events: SimEvent[] = result.events.filter((e) => e.type !== 'matchOver');
      const confirmed = session.sim.stateAt(session.sim.confirmedFrame + 1);
      if (!hasReportedOver && confirmed.phase.kind === 'over') {
        hasReportedOver = true;
        const { winner } = confirmed.phase;
        events.push({ type: 'matchOver', winner, frame: confirmed.frame });
        setup.onOver({ frame: confirmed.frame, hash: hashState(confirmed), winner });
      }
      return events;
    },
  };
}
