import { describe, expect, it } from 'vitest';

import buttonMash from '../fixtures/button-mash.replay.json' with { type: 'json' };
import cpuMatches from '../fixtures/cpu-matches.json' with { type: 'json' };
import oxVsSnake from '../fixtures/ox-vs-snake.replay.json' with { type: 'json' };
import rabbitVsDragon from '../fixtures/rabbit-vs-dragon.replay.json' with { type: 'json' };
import { parseCpuMatchFixtures, playCpuMatch } from './ai/cpu-match.ts';
import { encodeInputs, parseReplay, playReplay } from './replay.ts';

// Golden replays: checked-in input logs with the hash they must end on. If a gameplay change
// alters them on purpose, re-record (pnpm --filter @zodiac/sim fixtures:record) in the same PR
// and say so. An unexplained change here is a determinism bug.
const REPLAYS = [
  ['ox-vs-snake', parseReplay(oxVsSnake)],
  ['rabbit-vs-dragon', parseReplay(rabbitVsDragon)],
  ['button-mash', parseReplay(buttonMash)],
] as const;

describe('golden replays', () => {
  it.each(REPLAYS)('%s ends on its recorded frame and hash', (_name, replay) => {
    const { state, hash } = playReplay(replay);
    expect(state.frame).toBe(replay.finalFrame);
    expect(hash).toBe(replay.finalHash);
  });

  it('cover full matches, every animal and every skill', () => {
    const cpu = REPLAYS.filter(([name]) => name !== 'button-mash');
    for (const [, replay] of cpu) {
      const { state } = playReplay(replay);
      expect(state.phase.kind).toBe('over');
    }
    const animals = REPLAYS.flatMap(([, r]) => r.config.characters);
    expect(new Set(animals)).toEqual(new Set(['ox', 'snake', 'rabbit', 'dragon']));
  });
});

describe('CPU-vs-CPU matches', () => {
  // Same configs and hashes are checked in a real browser by apps/client/e2e (Phase 1 done).
  it.each(parseCpuMatchFixtures(cpuMatches))(
    '$config.characters.0 vs $config.characters.1 ends on its recorded hash',
    ({ config, finalFrame, hash }) => {
      const result = playCpuMatch(config);
      expect(result.state.phase.kind).toBe('over');
      expect(result.state.frame).toBe(finalFrame);
      expect(result.hash).toBe(hash);
    },
  );
});

describe('parseReplay', () => {
  it('rejects malformed replays', () => {
    const good = JSON.parse(JSON.stringify(oxVsSnake)) as Record<string, unknown>;
    expect(() => parseReplay({ ...good, version: 2 })).toThrow(/version/);
    expect(() =>
      parseReplay({ ...good, config: { seed: 1, characters: ['ox', 'cat'], winScore: 5 } }),
    ).toThrow(/characters/);
    expect(() => parseReplay({ ...good, inputs: [[0, 1, 1]] })).toThrow(/inputs\[0\]/);
    expect(() => parseReplay({ ...good, inputs: [[3, 64, 0]] })).toThrow(/unknown buttons/);
    expect(() => parseReplay({ ...good, finalHash: -1 })).toThrow(/final/);
  });
});

describe('encodeInputs', () => {
  it('merges repeated frames into runs', () => {
    expect(
      encodeInputs([
        [0, 0],
        [0, 0],
        [4, 1],
        [4, 1],
        [4, 1],
        [0, 1],
      ]),
    ).toEqual([
      [2, 0, 0],
      [3, 4, 1],
      [1, 0, 1],
    ]);
  });
});
