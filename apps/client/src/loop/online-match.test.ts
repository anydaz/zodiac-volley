import { createFakeNetwork, PERFECT_NETWORK } from '@zodiac/netcode';
import type { MatchConfig } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { cpuInputSource } from './offline-match';
import { createOnlineMatch, type OverReport } from './online-match';

const config: MatchConfig = { seed: 99, characters: ['rabbit', 'ox'], winScore: 2 };

describe('online match', () => {
  it('both players report the same result once it is confirmed, exactly once', () => {
    const network = createFakeNetwork({ ...PERFECT_NETWORK, delayMs: 40, jitterMs: 10 }, 5);
    const reports: [OverReport[], OverReport[]] = [[], []];
    const matches = ([0, 1] as const).map((side) =>
      createOnlineMatch(
        {
          config,
          localSide: side,
          transport: network.transports[side],
          history: null,
          onOver: (r) => reports[side].push(r),
          onDesync: () => {
            throw new Error('desync');
          },
        },
        cpuInputSource(config.seed, side),
      ),
    );
    for (let i = 0; i < 100_000 && (reports[0].length === 0 || reports[1].length === 0); i++) {
      network.advance(1000 / 60);
      for (const m of matches) m.step();
    }
    for (let i = 0; i < 120; i++) for (const m of matches) m.step();
    expect(reports[0]).toHaveLength(1);
    expect(reports[0]).toEqual(reports[1]);
  });
});
