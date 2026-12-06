import { FRAMES_PER_SECOND, secToFrames } from '@zodiac/sim';

/** Every netcode tunable in one place (docs/guidelines/simulation.md). */
export type NetConfig = {
  /** Frames a local input waits before it applies: higher = fewer rollbacks, more input lag. */
  readonly inputDelayFrames: number;
  /** Furthest back we re-simulate; beyond this the client stalls instead (P3.3). */
  readonly maxRollbackFrames: number;
  /** Snapshots kept in the ring buffer. Must cover the rollback window. */
  readonly snapshotCount: number;
  /** How often peers exchange state hashes to detect desyncs (P3.5). */
  readonly hashIntervalFrames: number;
  /** Frames of lead over the remote that time sync tolerates before slowing down (P3.4). */
  readonly syncToleranceFrames: number;
  /** While ahead, skip one tick per this many: lower = catches up faster, more visible. */
  readonly syncSkipIntervalFrames: number;
};

export const DEFAULT_NET_CONFIG: NetConfig = {
  inputDelayFrames: 2,
  maxRollbackFrames: 8,
  snapshotCount: 16,
  hashIntervalFrames: secToFrames(0.5),
  syncToleranceFrames: 1,
  syncSkipIntervalFrames: 20,
};

/** The input delay `inputDelayForPing` picks from: 2 frames (33 ms) to 4 (67 ms) of input lag. */
export const MIN_INPUT_DELAY_FRAMES = 2;
export const MAX_INPUT_DELAY_FRAMES = 4;

/** Which ping sample sets the delay: the 75th percentile, so ordinary jitter is covered too. */
const PING_PERCENTILE = 0.75;

/**
 * The input delay for a player whose round trips to the relay server took `pingSamplesMs`.
 * An input reaches the opponent after about one round trip (our half plus theirs, through the
 * server), and each frame of delay hides one frame of that, so fewer predictions go wrong.
 * Peers may pick different delays; the default when nothing was measured.
 */
export function inputDelayForPing(pingSamplesMs: readonly number[]): number {
  if (pingSamplesMs.length === 0) return DEFAULT_NET_CONFIG.inputDelayFrames;
  const sorted = [...pingSamplesMs].sort((a, b) => a - b);
  const pingMs = sorted[Math.floor((sorted.length - 1) * PING_PERCENTILE)] ?? 0;
  const frames = Math.round((pingMs * FRAMES_PER_SECOND) / 1000);
  return Math.min(MAX_INPUT_DELAY_FRAMES, Math.max(MIN_INPUT_DELAY_FRAMES, frames));
}
