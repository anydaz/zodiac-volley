// Regenerates the golden replays and CPU-match hashes in fixtures/.
// Run after an intended gameplay change: pnpm --filter @zodiac/sim fixtures:record
// and say so in the PR (docs/guidelines/simulation.md → Tests).
import { writeFileSync } from 'node:fs';

import { cpuInput, createCpuBrain } from '../src/ai/cpu.ts';
import { playCpuMatch } from '../src/ai/cpu-match.ts';
import { createMatch } from '../src/match.ts';
import { recordReplay } from '../src/replay.ts';
import { nextInt, seedRng } from '../src/rng.ts';
import { step } from '../src/step.ts';
import type { FrameInputs, MatchConfig } from '../src/types.ts';

const fixtures = new URL('../fixtures/', import.meta.url);
const write = (name: string, data: unknown): void => {
  writeFileSync(new URL(name, fixtures), `${JSON.stringify(data)}\n`);
  console.log(`wrote fixtures/${name}`);
};

/** Inputs of a CPU-vs-CPU match, recorded frame by frame. */
function cpuInputs(config: MatchConfig): FrameInputs[] {
  let state = createMatch(config);
  const brains = [createCpuBrain(config.seed, 0), createCpuBrain(config.seed, 1)] as const;
  const frames: FrameInputs[] = [];
  while (state.phase.kind !== 'over') {
    const inputs: FrameInputs = [cpuInput(state, 0, brains[0]), cpuInput(state, 1, brains[1])];
    frames.push(inputs);
    state = step(state, inputs).state;
  }
  return frames;
}

/** Button mashing: every button combination, changed every few frames. */
function mashInputs(seed: number, count: number): FrameInputs[] {
  const rng = { rng: seedRng(seed) };
  const frames: FrameInputs[] = [];
  let held: FrameInputs = [0, 0];
  for (let i = 0; i < count; i++) {
    if (i % 6 === 0) held = [nextInt(rng, 64), nextInt(rng, 64)];
    frames.push(held);
  }
  return frames;
}

const ox: MatchConfig = { seed: 1, characters: ['ox', 'snake'], winScore: 5 };
const rabbit: MatchConfig = { seed: 2, characters: ['rabbit', 'dragon'], winScore: 5 };
const mash: MatchConfig = { seed: 3, characters: ['snake', 'dragon'], winScore: 15 };

write('ox-vs-snake.replay.json', recordReplay(ox, cpuInputs(ox)));
write('rabbit-vs-dragon.replay.json', recordReplay(rabbit, cpuInputs(rabbit)));
write('button-mash.replay.json', recordReplay(mash, mashInputs(4, 6000)));

const cpuConfigs: MatchConfig[] = [
  { seed: 101, characters: ['ox', 'snake'], winScore: 15 },
  { seed: 102, characters: ['rabbit', 'dragon'], winScore: 15 },
  { seed: 103, characters: ['snake', 'rabbit'], winScore: 15 },
  { seed: 104, characters: ['dragon', 'ox'], winScore: 15 },
  { seed: 105, characters: ['horse', 'rabbit'], winScore: 15 },
  { seed: 106, characters: ['rat', 'dragon'], winScore: 15 },
  { seed: 107, characters: ['goat', 'horse'], winScore: 15 },
  { seed: 108, characters: ['dragon', 'rooster'], winScore: 15 },
  { seed: 109, characters: ['tiger', 'rooster'], winScore: 15 },
  { seed: 110, characters: ['monkey', 'tiger'], winScore: 15 },
  { seed: 111, characters: ['pig', 'goat'], winScore: 15 },
  { seed: 112, characters: ['dog', 'rooster'], winScore: 15 },
];
write(
  'cpu-matches.json',
  cpuConfigs.map((config) => {
    const { state, hash } = playCpuMatch(config);
    return { config, finalFrame: state.frame, score: state.score, hash };
  }),
);
