import { createMatch, hashState, step, type InputFrame } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { createFakeNetwork, PERFECT_NETWORK } from './fake-transport.ts';
import { DEFAULT_NET_CONFIG } from './net-config.ts';
import { createPeerSession, type PeerSession } from './peer-session.ts';
import { createRollbackSim } from './rollback.ts';
import { scriptedInput, TEST_CONFIG } from './test-support.ts';

/** The state both peers must reach: every logged input replayed from frame 0. */
function replayed(logs: readonly [readonly InputFrame[], readonly InputFrame[]], frames: number) {
  let state = createMatch(TEST_CONFIG);
  while (state.frame < frames) {
    const inputs = [logs[0][state.frame] ?? 0, logs[1][state.frame] ?? 0] as const;
    state = step(state, [inputs[0], inputs[1]]).state;
  }
  return state;
}

/** Everything a peer has sent so far, as the relay server would have logged it. */
const sentLog = (session: PeerSession): InputFrame[] =>
  Array.from(
    { length: session.sim.local.latestFrame + 1 },
    (_, f) => session.sim.local.get(f) ?? 0,
  );

describe('resuming a match from logged inputs (P4.6)', () => {
  it('moves the present to just behind the logged inputs, keeping the input delay', () => {
    const delay = 2;
    const local = Array.from({ length: 50 }, (_, f) => (f < delay ? 0 : scriptedInput(0, f)));
    const remote = Array.from({ length: 50 }, (_, f) => (f < delay ? 0 : scriptedInput(1, f)));
    const sim = createRollbackSim(TEST_CONFIG, 0, undefined, [local, remote]);
    expect(sim.state.frame).toBe(50 - delay);
    expect(hashState(sim.state)).toBe(hashState(replayed([local, remote], 50 - delay)));
    expect(sim.confirmedFrame).toBe(50 - delay - 1);
  });

  it('stops within rollback reach of a remote log that trails far behind', () => {
    const local = Array.from({ length: 200 }, () => 0);
    const remote = Array.from({ length: 40 }, () => 0);
    const sim = createRollbackSim(TEST_CONFIG, 1, undefined, [remote, local]);
    expect(sim.state.frame).toBe(39 + 8);
    // Our logged inputs stand; advancing doesn't try to schedule over them.
    for (let i = 0; i < 5; i++) sim.addRemoteInput(40 + i, 0);
    expect(sim.advance(0).isStalled).toBe(false);
  });

  it('resumes a log recorded with a smaller input delay than it now uses', () => {
    // Logged with no delay: frame 0 already has a press, which the opponent has played.
    const local = Array.from({ length: 30 }, (_, f) => scriptedInput(0, f) || 5);
    const remote = Array.from({ length: 30 }, (_, f) => scriptedInput(1, f));
    const net = { ...DEFAULT_NET_CONFIG, inputDelayFrames: 4 };
    const sim = createRollbackSim(TEST_CONFIG, 0, net, [local, remote]);
    expect(sim.local.get(0)).toBe(local[0]);
    expect(sim.state.frame).toBe(30 - 4);
    expect(hashState(sim.state)).toBe(hashState(replayed([local, remote], 30 - 4)));
  });

  it('resumes a log shorter than the input delay', () => {
    const net = { ...DEFAULT_NET_CONFIG, inputDelayFrames: 4 };
    const sim = createRollbackSim(TEST_CONFIG, 0, net, [[0], []]);
    expect(sim.local.latestFrame).toBe(3);
    expect(sim.state.frame).toBe(0);
  });

  it('a peer that drops and rejoins finishes in sync with one that stayed', () => {
    const network = createFakeNetwork({ ...PERFECT_NETWORK, delayMs: 3 });
    const [t0, t1] = network.transports;
    let a = createPeerSession({ config: TEST_CONFIG, localSide: 0, transport: t0 });
    const b = createPeerSession({ config: TEST_CONFIG, localSide: 1, transport: t1 });
    const tick = (s: PeerSession, side: 0 | 1): void => {
      if (s.state.phase.kind === 'over') s.poll();
      else s.tick(scriptedInput(side, s.state.frame));
    };

    for (let i = 0; i < 400; i++) {
      network.advance(1);
      tick(a, 0);
      tick(b, 1);
    }
    // A vanishes; B carries on alone and soon stalls on A's missing inputs.
    for (let i = 0; i < 120; i++) {
      network.advance(1);
      tick(b, 1);
    }
    expect(b.stats.stalls).toBeGreaterThan(0);

    a = createPeerSession({
      config: TEST_CONFIG,
      localSide: 0,
      transport: t0,
      history: [sentLog(a), sentLog(b)],
    });
    b.remoteRestarted();
    for (
      let i = 0;
      i < 20_000 && !(a.state.phase.kind === 'over' && b.state.phase.kind === 'over');
      i++
    ) {
      network.advance(1);
      tick(a, 0);
      tick(b, 1);
    }
    for (let i = 0; i < 100; i++) {
      network.advance(1);
      a.poll();
      b.poll();
    }

    expect(a.desync ?? b.desync).toBeNull();
    expect(a.verifiedFrame).toBeGreaterThan(400);
    const frame = Math.min(a.sim.confirmedFrame, b.sim.confirmedFrame) + 1;
    expect(a.state.phase.kind).toBe('over');
    expect(hashState(a.sim.stateAt(frame))).toBe(hashState(b.sim.stateAt(frame)));
  });
});
