import { readFileSync } from 'node:fs';

import {
  createMatch,
  hashState,
  parseReplay,
  step,
  type InputFrame,
  type MatchConfig,
  type Replay,
} from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { createMatchReferee } from './match-referee.ts';

const LIMITS = { maxLeadFrames: 60, maxResendFrames: 64 };
const NO_CLOCK_LIMIT = Number.MAX_SAFE_INTEGER;

/** sim's golden replays (packages/sim/fixtures), found next to its entry point. */
function goldenReplay(name: string): Replay {
  const url = new URL(`../fixtures/${name}.replay.json`, import.meta.resolve('@zodiac/sim'));
  return parseReplay(JSON.parse(readFileSync(url, 'utf8')));
}

/** Each side's per-frame inputs of a replay. */
function sides(replay: Replay): [InputFrame[], InputFrame[]] {
  const out: [InputFrame[], InputFrame[]] = [[], []];
  for (const [frames, left, right] of replay.inputs) {
    for (let i = 0; i < frames; i++) {
      out[0].push(left);
      out[1].push(right);
    }
  }
  return out;
}

/** The first over state, stepping the sim directly. */
function firstOver(config: MatchConfig, logs: [InputFrame[], InputFrame[]]) {
  let state = createMatch(config);
  while (state.phase.kind !== 'over') {
    state = step(state, [logs[0][state.frame] ?? 0, logs[1][state.frame] ?? 0]).state;
  }
  return state;
}

describe('match referee', () => {
  it.each(['ox-vs-snake', 'rabbit-vs-dragon', 'button-mash'])(
    'decides the golden replay %s like the sim, fed as two players resending in chunks',
    (name) => {
      const replay = goldenReplay(name);
      const logs = sides(replay);
      const referee = createMatchReferee(replay.config, LIMITS);
      // Seat 0 sends 7 new inputs per packet, seat 1 sends 5, each resending its last 3.
      const sent: [number, number] = [0, 0];
      while (sent[0] < logs[0].length || sent[1] < logs[1].length) {
        for (const [seat, chunk] of [
          [0, 7],
          [1, 5],
        ] as const) {
          const start = Math.max(0, sent[seat] - 3);
          const end = Math.min(logs[seat].length, sent[seat] + chunk);
          if (start >= end) continue;
          const result = referee.addInputs(
            seat,
            start,
            logs[seat].slice(start, end),
            NO_CLOCK_LIMIT,
          );
          expect(result).toEqual({ ok: true, value: undefined });
          sent[seat] = end;
        }
      }

      const over = firstOver(replay.config, logs);
      expect(over.phase.kind).toBe('over');
      expect(referee.outcome).toEqual({
        frame: over.frame,
        winner: over.phase.kind === 'over' ? over.phase.winner : -1,
        score: [over.score[0], over.score[1]],
        hash: hashState(over),
      });
    },
  );

  it('waits for both seats before simulating a frame', () => {
    const referee = createMatchReferee(goldenReplay('button-mash').config, LIMITS);
    referee.addInputs(0, 0, [1, 2, 3, 4], NO_CLOCK_LIMIT);
    expect(referee.frame).toBe(0);
    referee.addInputs(1, 0, [0, 0], NO_CLOCK_LIMIT);
    expect(referee.frame).toBe(2);
  });

  it('refuses gaps, rewritten inputs, ancient resends and inputs from the future', () => {
    const referee = createMatchReferee(goldenReplay('button-mash').config, LIMITS);
    referee.addInputs(0, 0, new Array<number>(200).fill(0), NO_CLOCK_LIMIT);
    expect(referee.addInputs(0, 201, [0], NO_CLOCK_LIMIT)).toEqual({ ok: false, error: 'gap' });
    expect(referee.addInputs(0, 150, [5], NO_CLOCK_LIMIT)).toEqual({
      ok: false,
      error: 'conflict',
    });
    expect(referee.addInputs(0, 100, [0, 0], NO_CLOCK_LIMIT)).toEqual({
      ok: false,
      error: 'too-old',
    });
    expect(referee.addInputs(0, 136, [0], NO_CLOCK_LIMIT).ok).toBe(true);
    expect(referee.addInputs(1, 0, new Array<number>(62).fill(0), 0)).toEqual({
      ok: false,
      error: 'too-far-ahead',
    });
    expect(referee.addInputs(1, 0, new Array<number>(61).fill(0), 0).ok).toBe(true);
    expect(referee.logs[0]).toHaveLength(200);
  });

  it('checks client reports once the match is decided', () => {
    const replay = goldenReplay('ox-vs-snake');
    const logs = sides(replay);
    const referee = createMatchReferee(replay.config, LIMITS);
    const over = firstOver(replay.config, logs);
    const honest = { frame: over.frame, hash: hashState(over), winner: 0 as const };
    expect(referee.checkReport(honest)).toBe('pending');
    for (let f = 0; f < logs[0].length; f += 64) {
      referee.addInputs(0, f, logs[0].slice(f, f + 64), NO_CLOCK_LIMIT);
      referee.addInputs(1, f, logs[1].slice(f, f + 64), NO_CLOCK_LIMIT);
    }
    expect(referee.checkReport(honest)).toBe('agrees');
    expect(referee.checkReport({ ...honest, hash: honest.hash ^ 1 })).toBe('differs');
    expect(referee.checkReport({ ...honest, winner: 1 })).toBe('differs');
  });
});
