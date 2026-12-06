import type { DesyncReport, FakeNetworkConditions } from '@zodiac/netcode';
import type { MatchConfig, SimState } from '@zodiac/sim';

import type { LocalInput } from '../input/local-input';
import type { MatchText } from '../render/match-text';
import { createMatchView, type MatchView } from '../render/match-view';
import type { SpriteChoice } from '../render/player-view';
import type { Scene } from '../render/scene';
import { createNetTestMatch, type NetTestMatch } from './net-test-match';
import { cpuInputSource, createOfflineMatch, type OfflineMatch } from './offline-match';
import { createOnlineMatch, type OnlineMatch, type OnlineMatchSetup } from './online-match';
import { createPresenter, type EventSink, type Presenter } from './presenter';

export type SessionSetup = {
  readonly config: MatchConfig;
  /** Side 1 is the CPU (and side 0 may use every key); otherwise two local players. */
  readonly isVsCpu: boolean;
  readonly text: MatchText;
  /**
   * Vs CPU only: play as two rollback peers over a fake network with these conditions (P3.6),
   * instead of stepping the sim directly. `null` for a plain offline match.
   */
  readonly network: FakeNetworkConditions | null;
  /** Against a player on another machine (P4.9); the local player uses every key. */
  readonly online: Omit<OnlineMatchSetup, 'config'> | null;
};

export type GameSession = {
  /** Starts a new match, replacing any running one. */
  start: (setup: SessionSetup) => void;
  /** Ends the match and removes it from the screen. */
  stop: () => void;
  /** While paused, ticks don't advance the sim (drawing goes on). */
  setPaused: (isPaused: boolean) => void;
  /** One fixed step: read input, step the sim, present events. */
  tick: () => void;
  draw: () => void;
  /** The running match's latest state, or `null`. */
  readonly state: SimState | null;
  /** The running match's two peers if it is a fake-network test, else `null`. */
  readonly netTest: NetTestMatch | null;
  /** The running match if it is online, else `null`. */
  readonly online: OnlineMatch | null;
};

type Running = {
  match: OfflineMatch;
  netTest: NetTestMatch | null;
  online: OnlineMatch | null;
  view: MatchView;
  presenter: Presenter;
};

/** Runs one offline match at a time: sim, view and event presentation together. */
export function createGameSession(
  scene: Scene,
  input: LocalInput,
  sinks: readonly EventSink[],
  spriteFor: SpriteChoice = () => undefined,
  onDesync: (report: DesyncReport) => void = () => undefined,
): GameSession {
  let running: Running | null = null;
  let isPaused = false;

  const stop = (): void => {
    running?.view.destroy();
    running = null;
  };

  return {
    start: ({ config, isVsCpu, text, network, online: onlineSetup }) => {
      stop();
      isPaused = false;
      const online = onlineSetup
        ? createOnlineMatch({ ...onlineSetup, config }, () => input.read(0, 'solo'))
        : null;
      const netTest =
        online === null && isVsCpu && network !== null
          ? createNetTestMatch(
              config,
              { local: () => input.read(0, 'solo'), remote: cpuInputSource(config.seed, 1) },
              network,
              { onDesync },
            )
          : null;
      const match =
        online ??
        netTest ??
        createOfflineMatch(
          config,
          isVsCpu
            ? [() => input.read(0, 'solo'), cpuInputSource(config.seed, 1)]
            : [() => input.read(0, 'versus'), () => input.read(1, 'versus')],
        );
      const view = createMatchView(scene, match.state, text, spriteFor);
      running = {
        match,
        netTest,
        online,
        view,
        presenter: createPresenter([view.showEvent, ...sinks]),
      };
    },
    stop,
    setPaused: (paused) => {
      isPaused = paused;
    },
    tick: () => {
      if (!running || isPaused) return;
      const { match, view, presenter } = running;
      const events = match.step();
      presenter.present(events, match.state);
      view.afterStep(match.state);
    },
    draw: () => {
      if (running) running.view.draw(running.match.state);
    },
    get state() {
      return running?.match.state ?? null;
    },
    get netTest() {
      return running?.netTest ?? null;
    },
    get online() {
      return running?.online ?? null;
    },
  };
}
