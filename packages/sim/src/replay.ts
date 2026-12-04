import { isCharacterId } from './characters/roster.ts';
import { hashState } from './hash.ts';
import type { InputFrame } from './input.ts';
import { assertValidConfig, createMatch } from './match.ts';
import { step } from './step.ts';
import type { FrameInputs, MatchConfig, SimState } from './types.ts';

/** Inputs run-length encoded: `[frames, left, right]` = both held for that many frames. */
export type InputRun = readonly [frames: number, left: InputFrame, right: InputFrame];

/**
 * A recorded match: config + every frame's inputs + the hash it must end on. Enough to replay
 * the match exactly on any machine (golden replays, and later match referee and replays).
 */
export type Replay = {
  readonly version: 1;
  readonly config: MatchConfig;
  readonly inputs: readonly InputRun[];
  readonly finalFrame: number;
  readonly finalHash: number;
};

/** Run-length encodes per-frame inputs. */
export function encodeInputs(frames: readonly FrameInputs[]): InputRun[] {
  const runs: [number, InputFrame, InputFrame][] = [];
  for (const [left, right] of frames) {
    const last = runs.at(-1);
    if (last && last[1] === left && last[2] === right) last[0] += 1;
    else runs.push([1, left, right]);
  }
  return runs;
}

/** Plays a replay's inputs from frame 0. Does not check the expected hash. */
export function playReplay(replay: Replay): { state: SimState; hash: number } {
  let state = createMatch(replay.config);
  for (const [frames, left, right] of replay.inputs) {
    for (let i = 0; i < frames; i++) state = step(state, [left, right]).state;
  }
  return { state, hash: hashState(state) };
}

/** Builds a replay from a config and the inputs that were played. */
export function recordReplay(config: MatchConfig, frames: readonly FrameInputs[]): Replay {
  const inputs = encodeInputs(frames);
  const { state, hash } = playReplay({ version: 1, config, inputs, finalFrame: 0, finalHash: 0 });
  return { version: 1, config, inputs, finalFrame: state.frame, finalHash: hash };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isUint = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Validates untrusted replay data (fixtures, uploads, the network). Throws on anything off. */
export function parseReplay(data: unknown): Replay {
  if (!isRecord(data) || data.version !== 1) throw new Error('replay: expected version 1');
  const { config, inputs, finalFrame, finalHash } = data;
  if (!isRecord(config) || !Array.isArray(config.characters) || config.characters.length !== 2) {
    throw new Error('replay: bad config');
  }
  const [left, right] = config.characters as unknown[];
  if (
    typeof left !== 'string' ||
    typeof right !== 'string' ||
    !isCharacterId(left) ||
    !isCharacterId(right)
  ) {
    throw new Error('replay: unknown characters');
  }
  const matchConfig: MatchConfig = {
    seed: Number(config.seed),
    characters: [left, right],
    winScore: Number(config.winScore),
  };
  assertValidConfig(matchConfig);
  if (!Array.isArray(inputs)) throw new Error('replay: inputs must be a list');
  const runs: InputRun[] = inputs.map((run: unknown, i) => {
    if (!Array.isArray(run) || run.length !== 3 || !run.every(isUint) || run[0] === 0) {
      throw new Error(`replay: inputs[${i}] must be [frames ≥ 1, left, right]`);
    }
    const [frames, l, r] = run as [number, number, number];
    if (l > 63 || r > 63) throw new Error(`replay: inputs[${i}] has unknown buttons`);
    return [frames, l, r];
  });
  if (!isUint(finalFrame) || !isUint(finalHash)) throw new Error('replay: bad final frame or hash');
  return { version: 1, config: matchConfig, inputs: runs, finalFrame, finalHash };
}
