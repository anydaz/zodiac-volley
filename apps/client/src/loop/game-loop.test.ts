import { describe, expect, it } from 'vitest';

import { STEP_MS } from './fixed-timestep';
import { startGameLoop, type FrameScheduler } from './game-loop';

/** A scheduler the test advances by hand. */
function fakeScheduler(): FrameScheduler & { fire: (timeMs: number) => void; pending: number } {
  let next: ((timeMs: number) => void) | null = null;
  let handle = 0;
  return {
    request: (callback) => {
      next = callback;
      handle += 1;
      return handle;
    },
    cancel: () => {
      next = null;
    },
    fire: (timeMs) => {
      const callback = next;
      next = null;
      callback?.(timeMs);
    },
    get pending() {
      return next ? 1 : 0;
    },
  };
}

describe('startGameLoop', () => {
  it('renders every frame and ticks at a fixed rate', () => {
    const scheduler = fakeScheduler();
    const calls: string[] = [];
    startGameLoop(
      { tick: () => calls.push('tick'), render: () => calls.push('render') },
      scheduler,
    );

    scheduler.fire(1000); // first frame only sets the clock
    scheduler.fire(1000 + STEP_MS * 2);
    expect(calls).toEqual(['render', 'tick', 'tick', 'render']);
  });

  it('runs ticks before the render of the same frame', () => {
    const scheduler = fakeScheduler();
    const calls: string[] = [];
    startGameLoop(
      { tick: () => calls.push('tick'), render: () => calls.push('render') },
      scheduler,
    );
    scheduler.fire(0);
    calls.length = 0;
    scheduler.fire(STEP_MS);
    expect(calls).toEqual(['tick', 'render']);
  });

  it('stops scheduling frames when stopped', () => {
    const scheduler = fakeScheduler();
    const loop = startGameLoop({ tick: () => undefined, render: () => undefined }, scheduler);
    scheduler.fire(0);
    loop.stop();
    expect(scheduler.pending).toBe(0);
  });

  it('does not catch up on time spent before resetClock', () => {
    const scheduler = fakeScheduler();
    let ticks = 0;
    const loop = startGameLoop({ tick: () => (ticks += 1), render: () => undefined }, scheduler);
    scheduler.fire(0);
    loop.resetClock();
    scheduler.fire(80);
    expect(ticks).toBe(0);
    scheduler.fire(80 + STEP_MS);
    expect(ticks).toBe(1);
  });
});
