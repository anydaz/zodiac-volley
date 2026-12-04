import { describe, expect, it } from 'vitest';

import { createFixedTimestep, MAX_ELAPSED_MS, STEP_MS } from './fixed-timestep';

describe('createFixedTimestep', () => {
  it('runs one step per 1/60 s of elapsed time', () => {
    const timestep = createFixedTimestep();
    expect(timestep.advance(STEP_MS)).toBe(1);
    expect(timestep.advance(STEP_MS * 3)).toBe(3);
  });

  it('carries leftover time into the next frame', () => {
    const timestep = createFixedTimestep(10);
    expect(timestep.advance(6)).toBe(0);
    expect(timestep.advance(6)).toBe(1);
    expect(timestep.advance(8)).toBe(1);
  });

  it('runs 60 steps per second on a 144 Hz display', () => {
    const timestep = createFixedTimestep();
    let steps = 0;
    for (let i = 0; i < 144; i++) steps += timestep.advance(1000 / 144);
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });

  it('clamps a long frame so a background tab does not fast-forward the game', () => {
    const timestep = createFixedTimestep();
    expect(timestep.advance(5_000)).toBe(Math.floor(MAX_ELAPSED_MS / STEP_MS));
  });

  it('ignores negative elapsed time', () => {
    const timestep = createFixedTimestep(10);
    expect(timestep.advance(-50)).toBe(0);
    expect(timestep.advance(10)).toBe(1);
  });

  it('drops leftover time on reset', () => {
    const timestep = createFixedTimestep(10);
    timestep.advance(9);
    timestep.reset();
    expect(timestep.advance(5)).toBe(0);
  });
});
