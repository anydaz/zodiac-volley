import { describe, expect, it } from 'vitest';

import { createFakeNetwork, PERFECT_NETWORK } from './fake-transport.ts';
import type { DesyncMessage, NetMessage } from './transport.ts';

const message = (frame: number): NetMessage =>
  ({ type: 'desync', frame, snapshot: {} }) as unknown as DesyncMessage;
const frames = (messages: NetMessage[]): number[] =>
  messages.map((m) => (m.type === 'desync' ? m.frame : -1));

describe('createFakeNetwork', () => {
  it('delivers after the delay, in each direction', () => {
    const network = createFakeNetwork({ ...PERFECT_NETWORK, delayMs: 50 });
    const [a, b] = network.transports;
    a.send(message(1));
    b.send(message(2));
    network.advance(49);
    expect(b.receive()).toEqual([]);
    network.advance(1);
    expect(frames(b.receive())).toEqual([1]);
    expect(frames(a.receive())).toEqual([2]);
    expect(b.receive()).toEqual([]);
  });

  it('copies messages instead of sharing them', () => {
    const network = createFakeNetwork();
    const sent = message(1);
    network.transports[0].send(sent);
    const [received] = network.transports[1].receive();
    expect(received).toEqual(sent);
    expect(received).not.toBe(sent);
  });

  it('loses and duplicates about the configured share', () => {
    const network = createFakeNetwork({ ...PERFECT_NETWORK, lossRate: 0.2, duplicateRate: 0.1 });
    for (let i = 0; i < 10_000; i++) network.transports[0].send(message(i));
    const received = network.transports[1].receive().length;
    const { lost, duplicated } = network.stats;
    expect(lost / 10_000).toBeCloseTo(0.2, 1);
    expect(duplicated / (10_000 - lost)).toBeCloseTo(0.1, 1);
    expect(received).toBe(10_000 - lost + duplicated);
  });

  it('reorders messages with jitter', () => {
    const network = createFakeNetwork({ ...PERFECT_NETWORK, delayMs: 50, jitterMs: 40 });
    for (let i = 0; i < 100; i++) {
      network.transports[0].send(message(i));
      network.advance(5);
    }
    network.advance(100);
    const received = frames(network.transports[1].receive());
    expect(received).toHaveLength(100);
    expect(received).not.toEqual([...received].sort((x, y) => x - y));
  });

  it('replays exactly from the same seed', () => {
    const run = (): number[] => {
      const network = createFakeNetwork({ ...PERFECT_NETWORK, lossRate: 0.5 }, 42);
      for (let i = 0; i < 50; i++) network.transports[0].send(message(i));
      return frames(network.transports[1].receive());
    };
    expect(run()).toEqual(run());
  });

  it('refuses impossible conditions', () => {
    expect(() => createFakeNetwork({ ...PERFECT_NETWORK, lossRate: 2 })).toThrow(RangeError);
    expect(() => createFakeNetwork({ ...PERFECT_NETWORK, delayMs: -1 })).toThrow(RangeError);
  });
});
