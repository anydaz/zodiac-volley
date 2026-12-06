import { describe, expect, it } from 'vitest';

import { decodeInputRuns, encodeInputRuns } from './input-runs.ts';

describe('input runs', () => {
  it('round-trip a log, merging held buttons', () => {
    const log = [0, 0, 0, 5, 5, 0, 63, 63, 63, 63];
    const runs = encodeInputRuns(log);
    expect(runs).toEqual([
      [3, 0],
      [2, 5],
      [1, 0],
      [4, 63],
    ]);
    expect(decodeInputRuns(runs)).toEqual(log);
  });

  it('encode an empty log as no runs', () => {
    expect(encodeInputRuns([])).toEqual([]);
    expect(decodeInputRuns([])).toEqual([]);
  });
});
