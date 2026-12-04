import {
  Button,
  constants,
  hashState,
  NO_INPUT,
  type InputFrame,
  type SimEvent,
} from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { DEFAULT_NET_CONFIG } from './net-config.ts';
import { createRollbackSim } from './rollback.ts';
import { createSnapshotRing } from './snapshot-ring.ts';
import { referenceState, scriptedInput, TEST_CONFIG } from './test-support.ts';

const DELAY = DEFAULT_NET_CONFIG.inputDelayFrames;

/** The remote player's true input on `frame` (their input delay applied). */
const remoteInput = (frame: number): InputFrame =>
  frame < DELAY ? NO_INPUT : scriptedInput(1, frame - DELAY);

describe('createSnapshotRing', () => {
  it('forgets a frame once the ring wraps past it', () => {
    const ring = createSnapshotRing(2);
    const sim = createRollbackSim(TEST_CONFIG, 0);
    ring.save(sim.state);
    expect(ring.load(0)).toBe(sim.state);
    for (let i = 0; i < 2; i++) {
      sim.advance(NO_INPUT);
      ring.save(sim.state);
    }
    expect(ring.has(0)).toBe(false);
    expect(() => ring.load(0)).toThrow(/No snapshot of frame 0/);
  });
});

describe('createRollbackSim', () => {
  it('plays local input after the input delay', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    sim.advance(Button.Right);
    expect(sim.local.get(DELAY)).toBe(Button.Right);
    expect(sim.state.frame).toBe(1);
  });

  it('ends on the true state when remote inputs arrive late and differ', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    const lagFrames = 6;
    let rolledBack = 0;
    for (let frame = 0; frame < 600; frame++) {
      const arrived = frame - lagFrames;
      if (arrived >= 0) sim.addRemoteInput(arrived, remoteInput(arrived));
      rolledBack += sim.advance(scriptedInput(0, frame)).rollbackFrames;
    }
    for (let frame = 600 - lagFrames; frame < 600; frame++) {
      sim.addRemoteInput(frame, remoteInput(frame));
    }
    sim.rollback();

    expect(rolledBack).toBeGreaterThan(0);
    expect(sim.confirmedFrame).toBe(599);
    expect(hashState(sim.state)).toBe(hashState(referenceState(TEST_CONFIG, 600, DELAY)));
  });

  it('does not roll back when the prediction was right', () => {
    const sim = createRollbackSim(TEST_CONFIG, 1);
    for (let frame = 0; frame < 4; frame++) sim.advance(NO_INPUT);
    sim.addRemoteInput(0, NO_INPUT);
    expect(sim.rollback().rollbackFrames).toBe(0);
    expect(sim.confirmedFrame).toBe(0);
  });

  it('re-simulates from the earliest wrong frame to the present', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    for (let frame = 0; frame < 5; frame++) sim.advance(NO_INPUT);
    sim.addRemoteInput(3, Button.Up);
    sim.addRemoteInput(1, Button.Left);
    expect(sim.confirmedFrame).toBe(-1);
    const result = sim.rollback();
    expect(result.rollbackFrames).toBe(4);
    expect(sim.state.frame).toBe(5);
  });

  it('reports the events of re-simulated frames again', () => {
    // The serve countdown ends with `rallyStart` on the last serve frame.
    const rallyFrame = constants.SERVE_FRAMES - 1;
    const sim = createRollbackSim(TEST_CONFIG, 0);
    for (let frame = 0; frame < rallyFrame; frame++) sim.addRemoteInput(frame, NO_INPUT);
    const firstTime: SimEvent[] = [];
    for (let frame = 0; frame <= rallyFrame; frame++)
      firstTime.push(...sim.advance(NO_INPUT).events);
    expect(firstTime).toContainEqual({ type: 'rallyStart', frame: rallyFrame });
    sim.addRemoteInput(rallyFrame, Button.Down);
    const replayed = sim.rollback();
    expect(replayed.rollbackFrames).toBe(1);
    expect(replayed.events).toContainEqual({ type: 'rallyStart', frame: rallyFrame });
  });
});
