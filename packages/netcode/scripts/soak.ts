// Phase 3 "done when": 100 full CPU-vs-CPU matches as two rollback peers at 150 ms round trip
// with 5% loss must never desync. Too slow for every test run, so it's a script:
//   pnpm --filter @zodiac/netcode soak [matches] [rttMs] [lossPercent]
import { CHARACTER_IDS, constants, type MatchConfig } from '@zodiac/sim';

import { playNetMatch } from '../src/net-match.ts';

const [matches = 100, rttMs = 150, lossPercent = 5] = process.argv.slice(2).map(Number);
const conditions = {
  delayMs: rttMs / 2,
  jitterMs: 10,
  lossRate: lossPercent / 100,
  duplicateRate: 0,
};

let failures = 0;
let deepest = 0;
let stalls = 0;
let frames = 0;
const startedMs = performance.now();
for (let i = 0; i < matches; i++) {
  const characters = [
    CHARACTER_IDS[i % CHARACTER_IDS.length],
    CHARACTER_IDS[(i * 3 + 1) % CHARACTER_IDS.length],
  ] as const;
  if (characters[0] === undefined || characters[1] === undefined) throw new Error('empty roster');
  const config: MatchConfig = {
    seed: (i * 2_654_435_761) >>> 0,
    characters: [characters[0], characters[1]],
    winScore: constants.DEFAULT_WIN_SCORE,
  };
  const result = playNetMatch(config, conditions, i + 1);
  const isOk = result.desync === null && result.isOver && result.hashes[0] === result.hashes[1];
  if (!isOk) {
    failures += 1;
    console.error(`match ${i} (${config.characters.join(' v ')}, seed ${config.seed}) FAILED`, {
      desyncFrame: result.desync?.frame,
      hashes: result.hashes,
      isOver: result.isOver,
    });
  }
  frames += result.frame;
  for (const s of result.stats) {
    deepest = Math.max(deepest, s.maxRollbackFrames);
    stalls += s.stalls;
  }
}
const seconds = ((performance.now() - startedMs) / 1000).toFixed(1);
console.log(
  `${matches} matches at ${rttMs} ms / ${lossPercent}% loss: ${failures} failed, ` +
    `${frames} frames, deepest rollback ${deepest}, ${stalls} stalled ticks (both peers), ${seconds} s`,
);
process.exitCode = failures === 0 ? 0 : 1;
