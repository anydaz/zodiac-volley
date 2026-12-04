import { secToFrames } from '@zodiac/sim';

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
