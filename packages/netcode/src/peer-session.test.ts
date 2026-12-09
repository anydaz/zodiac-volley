import { cpuInput, createCpuBrain, hashState, type MatchConfig, type Side } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { DEFAULT_NET_CONFIG } from './net-config.ts';
import { createPeerSession, type PeerSession, type TickOutcome } from './peer-session.ts';
import { createTestLink, scriptedInput, TEST_CONFIG } from './test-support.ts';

const peers = (delayTicks: number, config: MatchConfig = TEST_CONFIG) => {
  const link = createTestLink(delayTicks);
  const sessions = ([0, 1] as const).map((side: Side) =>
    createPeerSession({ config, localSide: side, transport: link.transports[side] }),
  ) as [PeerSession, PeerSession];
  return { link, sessions };
};

describe('createPeerSession', () => {
  it('keeps both peers on the same state over a slow link', () => {
    const { link, sessions } = peers(5);
    for (let tick = 0; tick < 900; tick++) {
      sessions.forEach((s, side) => s.tick(scriptedInput(side as Side, s.state.frame)));
      link.advance();
    }
    // Let the last inputs arrive without stepping further.
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(a.state.frame).toBe(b.state.frame);
    expect(a.sim.confirmedFrame).toBe(a.state.frame - 1);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Horse fences (a fence is rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['horse', 'horse'] };
    const { link, sessions } = peers(7, config);
    // CPU players, so the Horses actually drop fences; each plays from its own predicted state.
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let fenceFrames = 0;
    for (let tick = 0; tick < 1800; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'showFence')) fenceFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(fenceFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Rat splits (the fake ball is rolled-back state)', () => {
    // A longer match than the default first-to-3, so the half-charged skills come round.
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['rat', 'rat'], winScore: 15 };
    const { link, sessions } = peers(7, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let splitFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'decoyBall')) splitFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(splitFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Goat mountains (the raised floor is rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['goat', 'horse'], winScore: 15 };
    const { link, sessions } = peers(7, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let raisedFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'mountain')) raisedFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(raisedFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Rooster perches (the perch is rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['rooster', 'ox'], winScore: 15 };
    const { link, sessions } = peers(8, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let perchedFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'perch')) perchedFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(perchedFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Tiger roars (the shockwave and the panic are rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['tiger', 'tiger'], winScore: 15 };
    const { link, sessions } = peers(8, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let panicFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'roarPanic')) panicFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(panicFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Monkey towers (the tower is rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['monkey', 'monkey'], winScore: 15 };
    const { link, sessions } = peers(8, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let towerFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'hairCloneTower')) towerFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(towerFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('stays in sync through Pig mud (the mud is rolled-back state)', () => {
    const config: MatchConfig = { ...TEST_CONFIG, characters: ['pig', 'pig'], winScore: 15 };
    const { link, sessions } = peers(8, config);
    const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
    let mudFrames = 0;
    for (let tick = 0; tick < 7200; tick++) {
      sessions.forEach((s, side) => s.tick(cpuInput(s.state, side as Side, brains[side as Side])));
      if (sessions[0].state.effects.some((e) => e.kind === 'mudBath')) mudFrames++;
      link.advance();
    }
    for (let tick = 0; tick < 20; tick++) {
      sessions.forEach((s) => s.poll());
      link.advance();
    }
    const [a, b] = sessions;
    expect(mudFrames).toBeGreaterThan(0);
    expect(a.state.frame).toBe(b.state.frame);
    expect(hashState(a.state)).toBe(hashState(b.state));
  });

  it('measures the round trip in frames', () => {
    const { link, sessions } = peers(4);
    for (let tick = 0; tick < 120; tick++) {
      sessions.forEach((s) => s.tick(0));
      link.advance();
    }
    expect(sessions[0].rttFrames).toBeCloseTo(8, 0);
    expect(sessions[0].stats.pingMs).toBeCloseTo((8 * 1000) / 60, -1);
  });

  it('counts rollbacks and stalls', () => {
    const { link, sessions } = peers(12);
    const [a, b] = sessions;
    let rolledBack = 0;
    for (let tick = 0; tick < 240; tick++) {
      rolledBack += a.tick(scriptedInput(0, a.state.frame)).rollbackFrames;
      b.tick(scriptedInput(1, b.state.frame));
      link.advance();
    }
    const stats = a.stats;
    expect(rolledBack).toBeGreaterThan(0);
    expect(stats.maxRollbackFrames).toBeGreaterThan(0);
    expect(stats.maxRollbackFrames).toBeLessThanOrEqual(DEFAULT_NET_CONFIG.maxRollbackFrames);
    expect(stats.rollbackFramesPerSecond).toBeGreaterThan(0);
    expect(stats.rollbackFramesPerSecond).toBeLessThanOrEqual(rolledBack);
    // Inputs arrive 12 − 2 (input delay) = 10 frames late: past the 8-frame window.
    expect(stats.stalls).toBeGreaterThan(0);
  });

  it('slows the peer that started first until both run within a frame', () => {
    const { link, sessions } = peers(3);
    const [early, late] = sessions;
    // The early peer runs alone until it hits the rollback window and stalls.
    for (let tick = 0; tick < 30; tick++) {
      early.tick(0);
      link.advance();
    }
    const outcomes: Record<TickOutcome, number>[] = [0, 1].map(() => ({
      advanced: 0,
      stalled: 0,
      skipped: 0,
      idle: 0,
      desynced: 0,
    }));
    for (let tick = 0; tick < 900; tick++) {
      sessions.forEach((s, side) => {
        const counts = outcomes[side];
        if (counts) counts[s.tick(0).outcome] += 1;
      });
      link.advance();
      if (tick === 600) outcomes.forEach((c) => Object.assign(c, { stalled: 0, skipped: 0 }));
    }
    expect(outcomes[0]?.skipped).toBe(0);
    expect(outcomes[0]?.stalled).toBe(0);
    expect(outcomes[1]?.stalled).toBe(0);
    expect(Math.abs(early.state.frame - late.state.frame)).toBeLessThanOrEqual(1);
    expect(Math.abs(early.timeSync.advantageFrames)).toBeLessThanOrEqual(1);
  });

  it('agrees on state hashes every interval', () => {
    const { link, sessions } = peers(4);
    for (let tick = 0; tick < 300; tick++) {
      sessions.forEach((s, side) => s.tick(scriptedInput(side as Side, s.state.frame)));
      link.advance();
    }
    const interval = DEFAULT_NET_CONFIG.hashIntervalFrames;
    for (const s of sessions) {
      expect(s.desync).toBeNull();
      expect(s.verifiedFrame).toBeGreaterThanOrEqual(300 - 2 * interval);
      expect(s.verifiedFrame % interval).toBe(0);
    }
  });

  it('stops both peers and reports both states when they desync', () => {
    const link = createTestLink(4);
    // Same inputs, different seeds: as if one machine's sim had a determinism bug.
    const configs = [TEST_CONFIG, { ...TEST_CONFIG, seed: TEST_CONFIG.seed + 1 }] as const;
    const sessions = ([0, 1] as const).map((side) =>
      createPeerSession({
        config: configs[side],
        localSide: side,
        transport: link.transports[side],
      }),
    );
    const outcomes: string[] = [];
    for (let tick = 0; tick < 120; tick++) {
      sessions.forEach((s, side) =>
        outcomes.push(s.tick(scriptedInput(side as Side, tick)).outcome),
      );
      link.advance();
    }
    const interval = DEFAULT_NET_CONFIG.hashIntervalFrames;
    const [a, b] = sessions;
    expect(outcomes.at(-1)).toBe('desynced');
    for (const s of sessions) {
      expect(s.desync?.frame).toBe(interval);
      expect(s.desync?.remoteSnapshot).not.toBeNull();
      expect(s.desync?.inputLog[0].length).toBeGreaterThanOrEqual(interval);
      expect(s.desync?.inputLog[1].length).toBeGreaterThanOrEqual(interval);
    }
    expect(a?.desync?.localHash).toBe(b?.desync?.remoteHash);
    expect(a?.desync?.remoteSnapshot).toEqual(b?.desync?.localSnapshot);
    // Nothing moves after the desync.
    const frame = a?.state.frame;
    a?.tick(0);
    expect(a?.state.frame).toBe(frame);
  });
});
