import type { InputFrame, PerSide, SimState } from '@zodiac/sim';

/** Checkpoints kept per side while waiting for the other side's hash of the same frame. */
const KEPT_CHECKPOINTS = 8;

/** A state hash on a confirmed frame (`hashIntervalFrames` apart). */
export type Checkpoint = {
  readonly frame: number;
  readonly hash: number;
};

/** Two peers computed different states from the same inputs (P3.5). */
export type DesyncReport = {
  /** First checkpoint frame whose hashes differ. */
  readonly frame: number;
  readonly localHash: number;
  readonly remoteHash: number;
  /** Our state at `frame`. */
  readonly localSnapshot: SimState;
  /** The remote's state at `frame`, once its desync message arrives; `null` until then. */
  remoteSnapshot: SimState | null;
  /** Every confirmed input of the match, by side: replaying them reproduces the bug. */
  readonly inputLog: PerSide<InputFrame[]>;
};

/** Pairs our checkpoints with the remote's and spots the first that differs. */
export type DesyncDetector = {
  /** Records our hash of a confirmed frame, keeping the state in case it turns out wrong. */
  addLocal: (checkpoint: Checkpoint, snapshot: SimState) => void;
  /** Records the remote's hash of a confirmed frame. */
  addRemote: (checkpoint: Checkpoint) => void;
  /** Our newest checkpoint, sent with every message (so a lost one costs nothing). */
  readonly latestLocal: Checkpoint | null;
  /** Newest checkpoint frame both sides agreed on; -1 before any. */
  readonly verifiedFrame: number;
  /** The first disagreement, or `null`. */
  readonly mismatch: {
    readonly local: Checkpoint;
    readonly remote: Checkpoint;
    readonly snapshot: SimState;
  } | null;
};

/** An empty detector. */
export function createDesyncDetector(): DesyncDetector {
  const locals: { checkpoint: Checkpoint; snapshot: SimState }[] = [];
  const remotes: Checkpoint[] = [];
  let verifiedFrame = -1;
  let mismatch: DesyncDetector['mismatch'] = null;

  const compare = (frame: number): void => {
    if (mismatch !== null) return;
    const local = locals.find((l) => l.checkpoint.frame === frame);
    const remote = remotes.find((r) => r.frame === frame);
    if (local === undefined || remote === undefined) return;
    if (local.checkpoint.hash === remote.hash) {
      verifiedFrame = Math.max(verifiedFrame, frame);
    } else {
      mismatch = { local: local.checkpoint, remote, snapshot: local.snapshot };
    }
  };

  return {
    addLocal: (checkpoint, snapshot) => {
      locals.push({ checkpoint, snapshot });
      if (locals.length > KEPT_CHECKPOINTS) locals.shift();
      compare(checkpoint.frame);
    },
    addRemote: (checkpoint) => {
      if (remotes.some((r) => r.frame === checkpoint.frame)) return;
      remotes.push(checkpoint);
      if (remotes.length > KEPT_CHECKPOINTS) remotes.shift();
      compare(checkpoint.frame);
    },
    get latestLocal() {
      return locals.at(-1)?.checkpoint ?? null;
    },
    get verifiedFrame() {
      return verifiedFrame;
    },
    get mismatch() {
      return mismatch;
    },
  };
}
