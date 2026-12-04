import { cloneState, createMatch, step, type SimEvent, type SimState } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { cpuInputSource } from './offline-match';
import { createEventDeduper, createPresenter } from './presenter';

const jump = (frame: number, side: 0 | 1): SimEvent => ({ type: 'jump', side, frame });

describe('createEventDeduper', () => {
  it('passes new events through', () => {
    const deduper = createEventDeduper();
    expect(deduper.fresh([jump(5, 0), jump(5, 1)])).toEqual([jump(5, 0), jump(5, 1)]);
  });

  it('drops events of a frame that was already presented', () => {
    const deduper = createEventDeduper();
    deduper.fresh([jump(5, 0)]);
    expect(deduper.fresh([jump(5, 0)])).toEqual([]);
  });

  it('keeps the same event type for the other side, or on another frame', () => {
    const deduper = createEventDeduper();
    deduper.fresh([jump(5, 0)]);
    expect(deduper.fresh([jump(5, 1), jump(6, 0)])).toEqual([jump(5, 1), jump(6, 0)]);
  });

  it('keeps two identical events from one frame', () => {
    const deduper = createEventDeduper();
    const wall: SimEvent = { type: 'bounce', surface: 'wall', frame: 9 };
    expect(deduper.fresh([wall, wall])).toHaveLength(2);
    expect(deduper.fresh([wall, wall])).toHaveLength(0);
  });

  it('presents an event that a rollback adds to an old frame', () => {
    const deduper = createEventDeduper();
    deduper.fresh([jump(5, 0)]);
    expect(deduper.fresh([jump(5, 0), jump(5, 1)])).toEqual([jump(5, 1)]);
  });

  it('forgets frames older than its window', () => {
    const deduper = createEventDeduper(10);
    deduper.fresh([jump(1, 0)]);
    deduper.fresh([jump(20, 0)]);
    expect(deduper.fresh([jump(1, 0)])).toEqual([jump(1, 0)]);
  });

  it('presents frame 0 again after a reset (new match)', () => {
    const deduper = createEventDeduper();
    deduper.fresh([jump(0, 0)]);
    deduper.reset();
    expect(deduper.fresh([jump(0, 0)])).toEqual([jump(0, 0)]);
  });
});

describe('createPresenter', () => {
  it('plays each event once when frames are simulated again after a rollback', () => {
    const config = { seed: 7, characters: ['rabbit', 'dragon'] as const, winScore: 2 };
    const sources = [cpuInputSource(config.seed, 0), cpuInputSource(config.seed, 1)] as const;
    const ROLLBACK_FRAMES = 8;

    // Reference: every event of 600 frames, presented straight through.
    const inputs: (readonly [number, number])[] = [];
    const expected: string[] = [];
    let state: SimState = createMatch(config);
    const history: SimState[] = [];
    for (let f = 0; f < 600; f++) {
      history.push(cloneState(state));
      const frameInputs = [sources[0](state), sources[1](state)] as const;
      inputs.push(frameInputs);
      const result = step(state, frameInputs);
      state = result.state;
      for (const e of result.events) expected.push(`${e.frame}:${e.type}`);
    }
    expect(expected.length).toBeGreaterThan(5);

    // Same frames, but after every frame the last 8 are rolled back and simulated again.
    const presented: string[] = [];
    const presenter = createPresenter([(e) => presented.push(`${e.frame}:${e.type}`)]);
    for (let present = 1; present <= 600; present++) {
      const from = Math.max(0, present - ROLLBACK_FRAMES);
      let resim = history[from] ?? createMatch(config);
      for (let f = from; f < present; f++) {
        const result = step(resim, inputs[f] ?? [0, 0]);
        resim = result.state;
        presenter.present(result.events, resim);
      }
    }
    expect(presented).toEqual(expected);
  });

  it('hands every sink the event and the state after it', () => {
    const seen: [string, number][] = [];
    const presenter = createPresenter([
      (e, s) => seen.push([`a:${e.type}`, s.frame]),
      (e, s) => seen.push([`b:${e.type}`, s.frame]),
    ]);
    const state = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 3 });
    presenter.present([{ type: 'rallyStart', frame: 54 }], { ...state, frame: 55 });
    expect(seen).toEqual([
      ['a:rallyStart', 55],
      ['b:rallyStart', 55],
    ]);
  });
});
