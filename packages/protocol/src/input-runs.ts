import type { InputRuns } from './messages.ts';

/** Run-length encodes one side's inputs from frame 0, for `match:resume`. */
export function encodeInputRuns(inputs: readonly number[]): InputRuns {
  const runs: [number, number][] = [];
  for (const input of inputs) {
    const last = runs.at(-1);
    if (last !== undefined && last[1] === input) last[0] += 1;
    else runs.push([1, input]);
  }
  return runs;
}

/** Expands runs back into one input per frame. */
export function decodeInputRuns(runs: InputRuns): number[] {
  const inputs: number[] = [];
  for (const [frames, input] of runs) {
    for (let i = 0; i < frames; i++) inputs.push(input);
  }
  return inputs;
}
