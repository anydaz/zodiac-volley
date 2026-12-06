import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { GROUND_Y } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { liveMatch } from '../test-support.ts';
import type { BallState, SimState } from '../types.ts';
import { fireSkill, skillConditionMet, tryActivateSkill } from './activation.ts';
import { decoyBallsOf } from './decoy-split.ts';

const ratSkill = CHARACTERS.rat.skill;
if (ratSkill.id !== 'decoySplit') throw new Error('the Rat should have Decoy Split');
const spec = ratSkill;

/** About to cross the net from the Rat's (left) side, high above it. */
const CROSSING: BallState = { x: 398, y: 150, vx: 4, vy: 0, isPowered: false };

/** A live match, Rat on the left with the trick armed, and the ball placed as given. */
function armedMatch(ball: BallState, seed = 1): SimState {
  const state = liveMatch('rat', 'ox', seed);
  state.ball = { ...ball };
  fireSkill(state, 0);
  return state;
}

type Run = { state: SimState; events: SimEvent[] };

/** Steps with nobody pressing anything, until `until` holds or `frames` frames have run. */
function run(start: SimState, frames: number, until: (r: Run) => boolean = () => false): Run {
  const r: Run = { state: start, events: [] };
  for (let i = 0; i < frames && !until(r); i++) {
    const result = step(r.state, [NO_INPUT, NO_INPUT]);
    r.state = result.state;
    r.events.push(...result.events);
  }
  return r;
}

const hasEvent = (type: SimEvent['type']) => (r: Run) => r.events.some((e) => e.type === type);

/** The state right after the split, for a match on `seed`. */
const splitOn = (seed: number): SimState => run(armedMatch(CROSSING, seed), 1).state;

/** True if the real ball got the longer, higher half of the split. */
const isFarReal = (s: SimState): boolean => s.ball.vx > CROSSING.vx;

/** A seed whose split makes the far ball real (or the short one, when `farReal` is false). */
function seedWhere(farReal: boolean): number {
  for (let seed = 1; seed < 100; seed++) if (isFarReal(splitOn(seed)) === farReal) return seed;
  throw new Error('no such seed');
}

describe('Decoy Split (Rat)', () => {
  it('can only be used while the ball is on the Rat’s side', () => {
    const state = liveMatch('rat', 'ox');
    state.players[0].skillCooldownFrames = 0;
    state.ball = { ...CROSSING, x: 600 };
    expect(skillConditionMet(state, 0)).toBe(false);
    expect(tryActivateSkill(state, 0)).toBe(false);
    state.ball.x = 200;
    expect(skillConditionMet(state, 0)).toBe(true);
  });

  it('arms after its wind-up, and the ball stays whole on the Rat’s side', () => {
    const state = liveMatch('rat', 'ox');
    state.players[0].skillCooldownFrames = 0;
    state.ball = { x: 200, y: 100, vx: 0, vy: -4, isPowered: false };
    const casting = step(state, [inputOf(Button.Skill), NO_INPUT]).state;
    expect(casting.players[0].castFrames).toBe(spec.windupFrames);
    const r = run(casting, spec.windupFrames + 5);
    expect(r.state.effects.map((e) => e.kind)).toEqual(['decoyArmed']);
    expect(decoyBallsOf(r.state)).toEqual([]);
  });

  it('splits into two balls when the ball crosses the net, however many touches before', () => {
    const r = run(armedMatch(CROSSING), 1);
    const [fake] = decoyBallsOf(r.state);
    const ball = r.state.ball;
    expect(r.events.map((e) => e.type)).toContain('decoySplit');
    expect(r.state.effects.some((e) => e.kind === 'decoyArmed')).toBe(false);
    // Same spot, different directions: one flies longer and higher, the other short and low.
    expect(fake).toMatchObject({ x: ball.x, y: ball.y, isPowered: ball.isPowered });
    const [far, short] = ball.vx > (fake?.vx ?? 0) ? [ball, fake] : [fake, ball];
    expect(far?.vx).toBeCloseTo(CROSSING.vx * (1 + spec.spreadVxScale));
    expect(short?.vx).toBeCloseTo(CROSSING.vx * (1 - spec.spreadVxScale));
    expect((far?.vy ?? 0) < (short?.vy ?? 0)).toBe(true);
  });

  it('does not split a ball coming toward the Rat', () => {
    const r = run(armedMatch({ ...CROSSING, x: 402, vx: -4 }), 1);
    expect(decoyBallsOf(r.state)).toEqual([]);
    expect(r.state.effects.map((e) => e.kind)).toEqual(['decoyArmed']);
  });

  it('picks the real ball with the match RNG: either one can be real, the same on replay', () => {
    expect(seedWhere(true)).not.toBe(seedWhere(false));
    const seed = seedWhere(true);
    expect(splitOn(seed)).toEqual(splitOn(seed));
  });

  it('never scores with the fake: it pops when it lands, and the rally goes on', () => {
    // The real ball flies far, so the short fake lands first.
    const split = splitOn(seedWhere(true));
    const r = run(split, 120, hasEvent('decoyPop'));
    expect(r.state.phase.kind).toBe('play');
    expect(r.state.score).toEqual([0, 0]);
    expect(decoyBallsOf(r.state)).toEqual([]);
    expect(r.events.find((e) => e.type === 'decoyPop')).toMatchObject({
      side: 0,
      y: GROUND_Y - 20,
    });
    // The real one then lands and scores for the Rat.
    const end = run(r.state, 120, hasEvent('point'));
    expect(end.state.score).toEqual([1, 0]);
  });

  it('pops the fake when the real ball lands first, and the point counts', () => {
    const r = run(splitOn(seedWhere(false)), 120, hasEvent('point'));
    expect(r.state.score).toEqual([1, 0]);
    expect(r.events.map((e) => e.type)).toContain('decoyPop');
    expect(decoyBallsOf(r.state)).toEqual([]);
  });

  it('pops the fake when the opponent touches it, without hitting it back', () => {
    const split = splitOn(seedWhere(true));
    // Stand the Ox where the short fake comes down.
    const fake = decoyBallsOf(split)[0];
    split.players[1].x = (fake?.x ?? 0) + 100;
    const r = run(split, 120, hasEvent('decoyPop'));
    expect(r.events.map((e) => e.type)).not.toContain('bump');
    expect(r.state.players[1].hitCooldownFrames).toBe(0);
    expect(decoyBallsOf(r.state)).toEqual([]);
    expect(r.state.score).toEqual([0, 0]);
  });

  it('pops the fake when the opponent hits the real ball', () => {
    const split = splitOn(seedWhere(false));
    split.players[1].x = split.ball.x + 100;
    const r = run(split, 120, hasEvent('bump'));
    expect(r.events.map((e) => e.type)).toContain('decoyPop');
    expect(decoyBallsOf(r.state)).toEqual([]);
  });

  it('is used up, not refunded, if the rally ends before the ball crosses', () => {
    const state = armedMatch({ x: 200, y: 100, vx: 0, vy: 0, isPowered: false });
    state.players[0].skillCooldownFrames = 600;
    startRound(state);
    expect(state.effects).toEqual([]);
    expect(state.players[0].skillCooldownFrames).toBe(600);
  });
});
