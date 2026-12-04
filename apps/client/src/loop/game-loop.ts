import { createFixedTimestep, type FixedTimestep } from './fixed-timestep';

export type GameLoopCallbacks = {
  /** One fixed 60 Hz step: input, simulation, sim-driven effects. */
  tick: () => void;
  /** Once per animation frame, after the due ticks: draw the latest state. */
  render: () => void;
};

/** The browser's frame scheduler; replaced in tests. */
export type FrameScheduler = {
  request: (callback: (timeMs: number) => void) => number;
  cancel: (handle: number) => void;
};

export type GameLoop = {
  stop: () => void;
  /** Forgets time accumulated so far, e.g. when resuming from pause. */
  resetClock: () => void;
};

const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

/**
 * Drives the game: fixed-rate `tick`s from an accumulator, decoupled from the display's
 * refresh rate, and one `render` per animation frame.
 */
export function startGameLoop(
  callbacks: GameLoopCallbacks,
  scheduler: FrameScheduler = browserScheduler,
  timestep: FixedTimestep = createFixedTimestep(),
): GameLoop {
  let lastMs: number | null = null;
  let handle = 0;
  let isRunning = true;

  const frame = (timeMs: number): void => {
    if (!isRunning) return;
    const steps = lastMs === null ? 0 : timestep.advance(timeMs - lastMs);
    lastMs = timeMs;
    for (let i = 0; i < steps; i++) callbacks.tick();
    callbacks.render();
    handle = scheduler.request(frame);
  };
  handle = scheduler.request(frame);

  return {
    stop: () => {
      isRunning = false;
      scheduler.cancel(handle);
    },
    resetClock: () => {
      lastMs = null;
      timestep.reset();
    },
  };
}
