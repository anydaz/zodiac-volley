import type { FakeNetworkConditions, PeerStats } from '@zodiac/netcode';

const signed = (n: number): string => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;

/** The rollback debug overlay's lines (P3.7): connection, then how hard rollback is working. */
export function netStatsLines(
  stats: PeerStats,
  conditions: FakeNetworkConditions | null,
): string[] {
  const lines = [
    `PING ${Math.round(stats.pingMs)} MS`,
    `ROLLBACK ${stats.rollbackFramesPerSecond} F/S  MAX ${stats.maxRollbackFrames}`,
    `STALLS ${stats.stalls}  SKIPS ${stats.skips}`,
    `ADVANTAGE ${signed(stats.advantageFrames)} F`,
  ];
  if (conditions !== null) {
    const rttMs = Math.round(conditions.delayMs * 2);
    const loss = Math.round(conditions.lossRate * 100);
    const dup = Math.round(conditions.duplicateRate * 100);
    lines.push(`FAKE ${rttMs} MS +-${conditions.jitterMs}  LOSS ${loss}%  DUP ${dup}%`);
  }
  return lines;
}
