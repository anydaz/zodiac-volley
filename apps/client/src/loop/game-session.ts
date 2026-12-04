import type { MatchConfig, SimState } from '@zodiac/sim';

import type { LocalInput } from '../input/local-input';
import type { MatchText } from '../render/match-text';
import { createMatchView, type MatchView } from '../render/match-view';
import type { SpriteChoice } from '../render/player-view';
import type { Scene } from '../render/scene';
import { cpuInputSource, createOfflineMatch, type OfflineMatch } from './offline-match';
import { createPresenter, type EventSink, type Presenter } from './presenter';

export type SessionSetup = {
  readonly config: MatchConfig;
  /** Side 1 is the CPU (and side 0 may use every key); otherwise two local players. */
  readonly isVsCpu: boolean;
  readonly text: MatchText;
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
};

type Running = {
  match: OfflineMatch;
  view: MatchView;
  presenter: Presenter;
};

/** Runs one offline match at a time: sim, view and event presentation together. */
export function createGameSession(
  scene: Scene,
  input: LocalInput,
  sinks: readonly EventSink[],
  spriteFor: SpriteChoice = () => undefined,
): GameSession {
  let running: Running | null = null;
  let isPaused = false;

  const stop = (): void => {
    running?.view.destroy();
    running = null;
  };

  return {
    start: ({ config, isVsCpu, text }) => {
      stop();
      isPaused = false;
      const match = createOfflineMatch(
        config,
        isVsCpu
          ? [() => input.read(0, 'solo'), cpuInputSource(config.seed, 1)]
          : [() => input.read(0, 'versus'), () => input.read(1, 'versus')],
      );
      const view = createMatchView(scene, match.state, text, spriteFor);
      running = { match, view, presenter: createPresenter([view.showEvent, ...sinks]) };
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
  };
}
