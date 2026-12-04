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

  it('stalls instead of running past the rollback window', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    const max = DEFAULT_NET_CONFIG.maxRollbackFrames;
    for (let frame = 0; frame < max; frame++) {
      expect(sim.advance(NO_INPUT).isStalled).toBe(false);
    }
    const stalled = sim.advance(Button.Hit);
    expect(stalled.isStalled).toBe(true);
    expect(sim.state.frame).toBe(max);
    expect(sim.local.get(max + DELAY)).toBeUndefined();

    sim.addRemoteInput(0, NO_INPUT);
    expect(sim.advance(Button.Hit).isStalled).toBe(false);
    expect(sim.local.get(max + DELAY)).toBe(Button.Hit);
  });

  it('never rolls back further than the window', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    let deepest = 0;
    for (let frame = 0; frame < 300; frame++) {
      // The remote's inputs come in bursts, 20 frames late.
      if (frame % 20 === 0) {
        for (let f = Math.max(0, frame - 20); f < frame; f++) sim.addRemoteInput(f, remoteInput(f));
      }
      deepest = Math.max(deepest, sim.advance(scriptedInput(0, frame)).rollbackFrames);
    }
    expect(deepest).toBe(DEFAULT_NET_CONFIG.maxRollbackFrames);
  });

  it('refuses a snapshot ring smaller than the rollback window', () => {
    expect(() =>
      createRollbackSim(TEST_CONFIG, 0, { ...DEFAULT_NET_CONFIG, snapshotCount: 8 }),
    ).toThrow(/snapshotCount/);
  });

  it('projects the state to the frame the next local input applies to', () => {
    const sim = createRollbackSim(TEST_CONFIG, 0);
    for (let frame = 0; frame < 10; frame++) {
      sim.addRemoteInput(frame, remoteInput(frame));
      sim.advance(scriptedInput(0, frame));
    }
    const projected = sim.projectedState();
    expect(projected.frame).toBe(10 + DELAY);
    // With the remote's inputs known that far, the projection is the real future.
    for (let frame = 10; frame < 10 + DELAY; frame++) sim.addRemoteInput(frame, remoteInput(frame));
    expect(hashState(sim.projectedState())).toBe(
      hashState(referenceState(TEST_CONFIG, 10 + DELAY, DELAY)),
    );
    expect(sim.state.frame).toBe(10);
  });
});
