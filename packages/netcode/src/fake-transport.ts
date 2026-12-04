import { nextFloat, seedRng, type RngOwner } from '@zodiac/sim';

import type { NetMessage, Transport } from './transport.ts';

/** How bad the fake network is. Each direction behaves the same way, independently. */
export type FakeNetworkConditions = {
  /** One-way delay in ms (round trip = twice this). */
  readonly delayMs: number;
  /** Each message's delay varies by up to this much either way (reorders messages). */
  readonly jitterMs: number;
  /** Chance a message is lost, 0–1. */
  readonly lossRate: number;
  /** Chance a delivered message arrives twice (each copy with its own delay), 0–1. */
  readonly duplicateRate: number;
};

export const PERFECT_NETWORK: FakeNetworkConditions = {
  delayMs: 0,
  jitterMs: 0,
  lossRate: 0,
  duplicateRate: 0,
};

/** What the fake network did so far, both directions together. */
export type FakeNetworkStats = {
  readonly sent: number;
  readonly lost: number;
  readonly duplicated: number;
  readonly delivered: number;
};

/**
 * Two transports joined by a simulated network on a virtual clock (P3.6): runs two peers in one
 * process (tests, or two clients in one browser tab) with chosen latency, jitter, loss and
 * duplication. Seeded, so a failing test replays exactly.
 */
export type FakeNetwork = {
  /** The transport of peer 0 and of peer 1. */
  readonly transports: readonly [Transport, Transport];
  /** Moves the clock on; messages whose delay has passed become receivable. */
  advance: (elapsedMs: number) => void;
  /** Changes conditions for messages sent from now on. */
  setConditions: (conditions: FakeNetworkConditions) => void;
  readonly conditions: FakeNetworkConditions;
  readonly nowMs: number;
  readonly stats: FakeNetworkStats;
};

type InFlight = { readonly dueMs: number; readonly order: number; readonly message: NetMessage };

/** A fake network between two peers, with its own random stream from `seed` (uint32). */
export function createFakeNetwork(
  conditions: FakeNetworkConditions = PERFECT_NETWORK,
  seed = 1,
): FakeNetwork {
  let current = validated(conditions);
  const rng: RngOwner = { rng: seedRng(seed) };
  let nowMs = 0;
  let order = 0;
  const stats = { sent: 0, lost: 0, duplicated: 0, delivered: 0 };
  // inboxes[i]: messages on their way to peer i.
  const inboxes: [InFlight[], InFlight[]] = [[], []];

  const enqueue = (to: 0 | 1, message: NetMessage): void => {
    const jitter = (nextFloat(rng) * 2 - 1) * current.jitterMs;
    // Copied, as a real network would: the receiver must never share objects with the sender.
    const copy = JSON.parse(JSON.stringify(message)) as NetMessage;
    inboxes[to].push({
      dueMs: nowMs + Math.max(0, current.delayMs + jitter),
      order,
      message: copy,
    });
    order += 1;
  };

  const transport = (self: 0 | 1): Transport => {
    const other = self === 0 ? 1 : 0;
    return {
      send: (message) => {
        stats.sent += 1;
        if (nextFloat(rng) < current.lossRate) {
          stats.lost += 1;
          return;
        }
        enqueue(other, message);
        if (nextFloat(rng) < current.duplicateRate) {
          stats.duplicated += 1;
          enqueue(other, message);
        }
      },
      receive: () => {
        const inbox = inboxes[self];
        const due = inbox.filter((m) => m.dueMs <= nowMs);
        if (due.length === 0) return [];
        inboxes[self] = inbox.filter((m) => m.dueMs > nowMs);
        due.sort((a, b) => a.dueMs - b.dueMs || a.order - b.order);
        stats.delivered += due.length;
        return due.map((m) => m.message);
      },
    };
  };

  return {
    transports: [transport(0), transport(1)],
    advance: (elapsedMs) => {
      nowMs += Math.max(0, elapsedMs);
    },
    setConditions: (next) => {
      current = validated(next);
    },
    get conditions() {
      return current;
    },
    get nowMs() {
      return nowMs;
    },
    get stats() {
      return { ...stats };
    },
  };
}

function validated(conditions: FakeNetworkConditions): FakeNetworkConditions {
  const { delayMs, jitterMs, lossRate, duplicateRate } = conditions;
  if (!(delayMs >= 0) || !(jitterMs >= 0)) {
    throw new RangeError(`Delay and jitter must be ≥ 0 ms, got ${delayMs} and ${jitterMs}`);
  }
  if (!(lossRate >= 0 && lossRate <= 1) || !(duplicateRate >= 0 && duplicateRate <= 1)) {
    throw new RangeError(
      `Loss and duplicate rates must be in 0–1, got ${lossRate}, ${duplicateRate}`,
    );
  }
  return conditions;
}
