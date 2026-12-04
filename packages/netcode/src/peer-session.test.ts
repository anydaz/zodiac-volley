import { hashState, type Side } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { createPeerSession, type PeerSession, type TickOutcome } from './peer-session.ts';
import { createTestLink, scriptedInput, TEST_CONFIG } from './test-support.ts';

const peers = (delayTicks: number) => {
  const link = createTestLink(delayTicks);
  const sessions = ([0, 1] as const).map((side: Side) =>
    createPeerSession({ config: TEST_CONFIG, localSide: side, transport: link.transports[side] }),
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

  it('measures the round trip in frames', () => {
    const { link, sessions } = peers(4);
    for (let tick = 0; tick < 120; tick++) {
      sessions.forEach((s) => s.tick(0));
      link.advance();
    }
    expect(sessions[0].rttFrames).toBeCloseTo(8, 0);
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
});
