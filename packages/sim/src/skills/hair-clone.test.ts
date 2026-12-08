import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { GROUND_Y, HIT_COOLDOWN_FRAMES } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { step } from '../step.ts';
import { hitboxCentreY } from '../systems/ball-physics.ts';
import { feetRangeX, floorYOf, netTopYOf } from '../systems/court.ts';
import { cloneState } from '../clone.ts';
import { liveMatch } from '../test-support.ts';
import type { BallState, PlayerState, SimState } from '../index.ts';
import { cooldownFramesOf, skillConditionMet } from './activation.ts';
import {
  HAIR_CLONE_COUNT,
  hairCloneTowerOf,
  topCloneOf,
  TOWER_RISE_FRAMES,
  TOWER_SPEED_SCALE,
} from './hair-clone.ts';

const monkeySkill = CHARACTERS.monkey.skill;
if (monkeySkill.id !== 'hairClone') throw new Error('the Monkey should have Hair Clone');
const spec = monkeySkill;
const COOLDOWN_FRAMES = cooldownFramesOf(spec);
const DURATION_FRAMES = spec.durationSec * 60;
const { radius: RADIUS, runSpeed: RUN_SPEED } = physicsOf('monkey');
/** One storey of the tower: feet on the hitbox top of the body below. */
const STOREY = 2 * RADIUS;

/** Out of everyone's reach, high on the right: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 700, y: 40, vx: 0, vy: 0, isPowered: false };

type Inputs = (i: number) => readonly [InputFrame, InputFrame];
type Run = { state: SimState; events: SimEvent[]; states: SimState[] };

/** Steps `frames` frames, parking the ball first unless `freeBall`. */
function run(start: SimState, frames: number, inputs: Inputs, freeBall = false): Run {
  let state = start;
  const events: SimEvent[] = [];
  const states: SimState[] = [];
  for (let i = 0; i < frames; i++) {
    if (!freeBall) state.ball = { ...PARKED_BALL };
    const result = step(state, inputs(i));
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { state, events, states };
}

const idle: Inputs = () => [NO_INPUT, NO_INPUT];
const hold =
  (...buttons: number[]): Inputs =>
  () => [inputOf(...buttons), NO_INPUT];
const pressSkill = hold(Button.Skill);

/** A live match with a charged Monkey on the left at x = 120. */
function monkeyMatch(setup?: (s: SimState) => void): SimState {
  const state = liveMatch('monkey', 'ox');
  state.players[0].skillCooldownFrames = 0;
  state.players[0].x = 120;
  state.ball = { ...PARKED_BALL };
  setup?.(state);
  return state;
}

/** The tower's clones, lowest first; fails the test if there is no tower. */
function clonesOf(state: SimState): readonly PlayerState[] {
  const tower = hairCloneTowerOf(state, 0);
  if (!tower) throw new Error('expected a tower');
  return tower.clones;
}

/** The top clone; fails the test if there is no tower. */
function topOf(state: SimState): PlayerState {
  const top = topCloneOf(state, 0);
  if (!top) throw new Error('expected a tower');
  return top;
}

/** The middle clone (the one standing on the Monkey's head). */
const middleOf = (state: SimState): PlayerState => clonesOf(state)[0] as PlayerState;

/** A Monkey with its tower just cast (still rising). */
const castMatch = (setup?: (s: SimState) => void): SimState =>
  run(monkeyMatch(setup), 1, pressSkill).state;

/** A Monkey with its tower cast and fully risen. */
const towerMatch = (setup?: (s: SimState) => void): SimState =>
  run(castMatch(setup), TOWER_RISE_FRAMES, idle).state;

/** Puts the ball still on `p`'s hitbox centre (shifted by dx, dy), so they touch it next frame. */
function ballOn(state: SimState, p: PlayerState, dx = 0, dy = 0): void {
  state.ball = { x: p.x + dx, y: hitboxCentreY(p) + dy, vx: 0, vy: 0, isPowered: false };
}

const touchesIn = (events: readonly SimEvent[]): SimEvent[] =>
  events.filter((e) => e.type === 'bump' || e.type === 'spike' || e.type === 'deflect');

describe('Hair Clone tower (Monkey)', () => {
  it('is a 4 / 2 / 3 Monkey with a 25 s cooldown and a 3 s tower of 2 clones', () => {
    expect(CHARACTERS.monkey.stats).toEqual({ speed: 4, power: 2, size: 3 });
    expect(RADIUS).toBe(40);
    expect(spec.cooldownSec).toBe(25);
    expect(DURATION_FRAMES).toBe(180);
    expect(HAIR_CLONE_COUNT).toBe(2);
    expect(TOWER_RISE_FRAMES).toBe(12);
    expect(TOWER_SPEED_SCALE).toBe(0.6);
  });

  describe('casting', () => {
    it('casts on the ground with the ball on either side', () => {
      for (const ballX of [200, 600]) {
        const start = monkeyMatch((s) => (s.ball.x = ballX));
        expect(skillConditionMet(start, 0)).toBe(true);
        const { state, events } = run(start, 1, pressSkill, true);
        expect(clonesOf(state)).toHaveLength(HAIR_CLONE_COUNT);
        expect(events).toContainEqual(
          expect.objectContaining({ type: 'skillFire', skill: 'hairClone' }),
        );
      }
    });

    it('casts in the air, the ring never grey', () => {
      const { state: airborne } = run(monkeyMatch(), 4, hold(Button.Up));
      expect(airborne.players[0].isAirborne).toBe(true);
      for (const ballX of [200, 600]) {
        airborne.ball.x = ballX;
        expect(skillConditionMet(airborne, 0)).toBe(true);
      }
      const { state } = run(airborne, 1, pressSkill);
      expect(state.players[0].isAirborne).toBe(true);
      expect(clonesOf(state)).toHaveLength(HAIR_CLONE_COUNT);
    });

    it('does nothing outside live play', () => {
      for (const phase of [
        { kind: 'serve', framesLeft: 30 } as const,
        { kind: 'point', framesLeft: 60, scorer: 1 } as const,
      ]) {
        const start = monkeyMatch((s) => (s.phase = phase));
        const { state, events } = run(start, 1, pressSkill);
        expect(hairCloneTowerOf(state, 0)).toBeUndefined();
        expect(events.some((e) => e.type === 'skillFire')).toBe(false);
      }
    });

    it('does nothing when pressed again while the tower is up', () => {
      const start = castMatch();
      const tower = hairCloneTowerOf(start, 0);
      // Even with the cooldown somehow clear, a second press must not build a second tower.
      const { state, events } = run(start, 30, pressSkill);
      expect(state.effects.filter((e) => e.kind === 'hairCloneTower')).toHaveLength(1);
      expect(events.some((e) => e.type === 'skillFire')).toBe(false);
      expect(hairCloneTowerOf(state, 0)?.framesLeft).toBe((tower?.framesLeft ?? 0) - 30);
    });
  });

  describe('shape', () => {
    it('stacks each clone one storey above the body below, the top one 160 px up', () => {
      const state = towerMatch();
      const monkey = state.players[0];
      expect(monkey.y).toBe(GROUND_Y);
      clonesOf(state).forEach((clone, i) => {
        expect(clone.x).toBe(monkey.x);
        expect(clone.y).toBeCloseTo(monkey.y - (i + 1) * STOREY, 9);
        expect(clone.isAirborne).toBe(false);
      });
      expect(GROUND_Y - topOf(state).y).toBeCloseTo(160, 9);
    });

    it('rises into place over the 12-frame wind-up, touching nothing until it stands', () => {
      // Cast frame (frame 1 of the rise) with the ball sitting on the Monkey: no touch.
      const start = monkeyMatch();
      ballOn(start, start.players[0]);
      const cast = run(start, 1, pressSkill, true);
      expect(touchesIn(cast.events)).toEqual([]);
      let state = cast.state;
      expect(hairCloneTowerOf(state, 0)?.riseFramesLeft).toBe(TOWER_RISE_FRAMES - 1);
      let lastTopY = topOf(state).y;
      // Frames 2 .. 11: a ball on the Monkey, then on each clone in turn; nobody touches it.
      for (let i = 0; i < TOWER_RISE_FRAMES - 2; i++) {
        const bodies = [state.players[0], ...clonesOf(state)];
        ballOn(state, bodies[i % bodies.length] as PlayerState);
        const result = run(state, 1, hold(Button.Hit), true);
        expect(touchesIn(result.events)).toEqual([]);
        state = result.state;
        expect(topOf(state).y).toBeLessThan(lastTopY);
        lastTopY = topOf(state).y;
      }
      expect(hairCloneTowerOf(state, 0)?.riseFramesLeft).toBe(1);
      // Frame 12: the tower stands in place and touches again.
      ballOn(state, state.players[0]);
      const { state: risen, events } = run(state, 1, idle, true);
      expect(hairCloneTowerOf(risen, 0)?.riseFramesLeft).toBe(0);
      expect(topOf(risen).y).toBeCloseTo(GROUND_Y - 2 * STOREY, 9);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'bump', side: 0 })]);
    });
  });

  describe('movement', () => {
    it('walks as one at the reduced speed', () => {
      const start = towerMatch();
      const { state } = run(start, 10, hold(Button.Right));
      const monkey = state.players[0];
      expect(monkey.x).toBeCloseTo(120 + 10 * RUN_SPEED * TOWER_SPEED_SCALE, 9);
      for (const clone of clonesOf(state)) expect(clone.x).toBe(monkey.x);
      // The clones keep their storeys while walking.
      expect(topOf(state).y).toBeCloseTo(GROUND_Y - 2 * STOREY, 9);
    });

    it('is clamped at the wall and at the net', () => {
      for (const [button, edge] of [
        [Button.Left, 'min'],
        [Button.Right, 'max'],
      ] as const) {
        const { states } = run(towerMatch(), 120, hold(button));
        const last = states.at(-1) as SimState;
        const range = feetRangeX(last, last.players[0]);
        expect(last.players[0].x).toBe(range[edge]);
        for (const clone of clonesOf(last)) expect(clone.x).toBe(range[edge]);
        for (const s of states) {
          const r = feetRangeX(s, s.players[0]);
          for (const body of [s.players[0], ...clonesOf(s)]) {
            expect(body.x).toBeGreaterThanOrEqual(r.min);
            expect(body.x).toBeLessThanOrEqual(r.max);
          }
        }
      }
    });

    it('stays inside a half an Ox’s Plow pulled the net into', () => {
      const start = towerMatch((s) => {
        s.net.x = 250;
        s.effects.push({ kind: 'plow', owner: 1, framesLeft: 300, targetX: 250, slideSpeed: 8.5 });
      });
      const range = feetRangeX(start, start.players[0]);
      expect(range.max).toBeLessThan(250);
      const { states } = run(start, 60, hold(Button.Right));
      for (const s of states) {
        for (const body of [s.players[0], ...clonesOf(s)]) {
          expect(body.x).toBeLessThanOrEqual(range.max);
        }
      }
      expect((states.at(-1) as SimState).players[0].x).toBe(range.max);
    });

    it('rides a Goat’s Mountain floor', () => {
      const start = towerMatch((s) => {
        s.effects.push({
          kind: 'mountain',
          owner: 0,
          framesLeft: 200,
          totalFrames: 300,
          rampFrames: 18,
          heightPx: 45,
        });
      });
      const { states } = run(start, 30, idle);
      for (const s of states) {
        const floor = floorYOf(s, 0);
        expect(s.players[0].y).toBe(floor);
        clonesOf(s).forEach((clone, i) => {
          expect(clone.y).toBeCloseTo(floor - (i + 1) * STOREY, 9);
        });
      }
      const last = states.at(-1) as SimState;
      expect(last.players[0].y).toBe(GROUND_Y - 45);
      expect(topOf(last).y).toBeCloseTo(GROUND_Y - 45 - 2 * STOREY, 9);
    });

    it('cast in the air falls with the Monkey and stacks on landing', () => {
      const { state: airborne } = run(monkeyMatch(), 6, hold(Button.Up));
      const cast = run(airborne, 1, pressSkill).state;
      let state = cast;
      let landed = false;
      for (let i = 0; i < 120 && !landed; i++) {
        state = run(state, 1, idle).state;
        const monkey = state.players[0];
        // Every frame the clones stand on the Monkey (rising in at first), airborne or not.
        const risen = 1 - (hairCloneTowerOf(state, 0)?.riseFramesLeft ?? 0) / TOWER_RISE_FRAMES;
        clonesOf(state).forEach((clone, i) => {
          expect(clone.x).toBe(monkey.x);
          expect(clone.y).toBeCloseTo(monkey.y - (i + 1) * STOREY * risen, 9);
        });
        landed = !monkey.isAirborne;
      }
      expect(landed).toBe(true);
      const { state: risen } = run(state, TOWER_RISE_FRAMES, idle);
      expect(risen.players[0].y).toBe(GROUND_Y);
      clonesOf(risen).forEach((clone, i) => {
        expect(clone.y).toBeCloseTo(GROUND_Y - (i + 1) * STOREY, 9);
        expect(clone.isAirborne).toBe(false);
      });
    });

    it('never dives while stacked', () => {
      const start = towerMatch();
      const { state, events } = run(start, 10, hold(Button.Right, Button.Hit));
      expect(events.some((e) => e.type === 'dive')).toBe(false);
      expect(state.players[0].dive).toBeNull();
      for (const clone of clonesOf(state)) expect(clone.dive).toBeNull();
    });
  });

  describe('spike and jump', () => {
    it('hit spikes a ball in the top clone’s reach without a jump', () => {
      const start = towerMatch();
      const top = topOf(start);
      ballOn(start, top);
      const { state, events } = run(start, 1, hold(Button.Hit, Button.Right), true);
      expect(topOf(state).isAirborne).toBe(false);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'spike', side: 0 })]);
      expect(state.ball.isPowered).toBe(true);
      expect(state.ball.vx).toBeGreaterThan(0);
      expect(state.ball.vy).toBeGreaterThan(0);
    });

    it('hit spikes a ball above the net within reach', () => {
      const start = towerMatch((s) => (s.players[0].x = 9999));
      const top = topOf(start);
      // Up against the net, the ball over the tape at the top clone's reach.
      ballOn(start, top, RADIUS);
      expect(start.ball.y).toBeLessThan(netTopYOf(start));
      const { events } = run(start, 1, hold(Button.Hit, Button.Right), true);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'spike', side: 0 })]);
    });

    it('jump sends the top clone up and lands it back on top; the rest stays put', () => {
      const start = towerMatch();
      const monkeyY = start.players[0].y;
      const middleY = middleOf(start).y;
      const topY = topOf(start).y;
      const { state: jumped, events } = run(start, 1, hold(Button.Up));
      expect(events).toContainEqual(expect.objectContaining({ type: 'jump', side: 0 }));
      expect(topOf(jumped).isAirborne).toBe(true);
      expect(topOf(jumped).vy).toBeLessThan(0);
      expect(topOf(jumped).y).toBeLessThan(topY);
      expect(jumped.players[0].isAirborne).toBe(false);
      expect(jumped.players[0].y).toBe(monkeyY);
      expect(middleOf(jumped).y).toBe(middleY);

      const { states } = run(jumped, 60, idle);
      for (const s of states) {
        expect(s.players[0].y).toBe(monkeyY);
        expect(middleOf(s).y).toBe(middleY);
        expect(topOf(s).y).toBeLessThanOrEqual(topY);
      }
      const last = states.at(-1) as SimState;
      expect(topOf(last).isAirborne).toBe(false);
      expect(topOf(last).y).toBe(topY);
      expect(topOf(last).x).toBe(last.players[0].x);
    });

    it('the top clone spikes in the air after its jump', () => {
      const { state: jumped } = run(towerMatch(), 8, hold(Button.Up));
      const top = topOf(jumped);
      expect(top.isAirborne).toBe(true);
      ballOn(jumped, top);
      const { events } = run(jumped, 1, hold(Button.Hit), true);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'spike', side: 0 })]);
    });
  });

  describe('touches', () => {
    it('the Monkey and the middle clone bump for the Monkey', () => {
      for (const which of ['monkey', 'middle'] as const) {
        const start = towerMatch();
        ballOn(start, which === 'monkey' ? start.players[0] : middleOf(start));
        const { events } = run(start, 1, idle, true);
        expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'bump', side: 0 })]);
      }
    });

    it('a ball both the middle and the top clone could touch goes to the top clone', () => {
      const start = towerMatch();
      // On the storey line between them, in reach of both; only the top clone can spike.
      ballOn(start, middleOf(start), 0, -RADIUS);
      const { events } = run(start, 1, hold(Button.Hit), true);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'spike', side: 0 })]);
    });

    it('a ball both the Monkey and the middle clone could touch goes to the middle clone', () => {
      const start = towerMatch();
      const monkeyY = start.players[0].y;
      // On the Monkey's head, in reach of both: the middle clone pushes it down, the Monkey up.
      ballOn(start, start.players[0], 0, -RADIUS);
      const { state, events } = run(start, 1, idle, true);
      expect(touchesIn(events)).toEqual([expect.objectContaining({ type: 'bump', side: 0 })]);
      expect(state.ball.y).toBeGreaterThan(monkeyY - STOREY);
    });

    it('a touch by any body makes every body wait', () => {
      for (const pick of [
        (s: SimState) => s.players[0],
        (s: SimState) => middleOf(s),
        (s: SimState) => topOf(s),
      ]) {
        const start = towerMatch();
        ballOn(start, pick(start));
        const { state } = run(start, 1, idle, true);
        for (const body of [state.players[0], ...clonesOf(state)]) {
          expect(body.hitCooldownFrames).toBe(HIT_COOLDOWN_FRAMES);
        }
        // The ball on another body right away: nobody touches it.
        for (const other of [state.players[0], ...clonesOf(state)]) {
          const s = cloneState(state);
          const body = [s.players[0], ...clonesOf(s)].find((b) => b.y === other.y) as PlayerState;
          ballOn(s, body);
          expect(touchesIn(run(s, 1, idle, true).events)).toEqual([]);
        }
      }
    });
  });

  describe('duration', () => {
    it('lasts 180 live frames, holding the cooldown, then starts it', () => {
      const cast = run(monkeyMatch(), 1, pressSkill);
      expect(cast.state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
      // The cast frame is the first of the 180.
      const { states, events } = run(cast.state, DURATION_FRAMES - 1, idle);
      const beforeEnd = states.at(-2) as SimState;
      expect(hairCloneTowerOf(beforeEnd, 0)).toBeDefined();
      expect(beforeEnd.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
      const last = states.at(-1) as SimState;
      expect(hairCloneTowerOf(last, 0)).toBeUndefined();
      expect(events.filter((e) => e.type === 'hairCloneVanish')).toHaveLength(HAIR_CLONE_COUNT);
      expect(last.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 1);
      const { state } = run(last, 10, idle);
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 11);
    });

    it('ends at once with the rally, one puff per clone', () => {
      const start = towerMatch();
      const where = clonesOf(start).map((c) => ({ x: c.x, y: c.y }));
      start.phase = { kind: 'point', framesLeft: 60, scorer: 1 };
      const { state, events } = run(start, 1, idle);
      expect(hairCloneTowerOf(state, 0)).toBeUndefined();
      const vanishes = events.filter((e) => e.type === 'hairCloneVanish');
      expect(vanishes).toHaveLength(HAIR_CLONE_COUNT);
      vanishes.forEach((e, i) => {
        expect(e).toMatchObject({ side: 0, x: where[i]?.x });
      });
    });

    it('ends with the rally when the ball lands', () => {
      const start = towerMatch();
      start.ball = { x: 700, y: GROUND_Y - 30, vx: 0, vy: 10, isPowered: false };
      const { state, events } = run(start, 3, idle, true);
      expect(events).toContainEqual(expect.objectContaining({ type: 'point' }));
      expect(hairCloneTowerOf(state, 0)).toBeUndefined();
      expect(events.filter((e) => e.type === 'hairCloneVanish')).toHaveLength(HAIR_CLONE_COUNT);
    });
  });

  describe('other skills', () => {
    it('Stone Gaze freezes the whole tower while its 3 s keep running', () => {
      const start = towerMatch();
      start.players[0].stoneFrames = 30;
      const x0 = start.players[0].x;
      const topY = topOf(start).y;
      const framesLeft = hairCloneTowerOf(start, 0)?.framesLeft ?? 0;
      const { state, events } = run(start, 10, hold(Button.Right, Button.Up, Button.Hit));
      expect(state.players[0].x).toBe(x0);
      for (const clone of clonesOf(state)) {
        expect(clone.x).toBe(x0);
        expect(clone.stoneFrames).toBe(state.players[0].stoneFrames);
      }
      expect(topOf(state).isAirborne).toBe(false);
      expect(topOf(state).y).toBe(topY);
      expect(topOf(state).spikeFrames).toBe(0);
      expect(events.some((e) => e.type === 'jump')).toBe(false);
      expect(hairCloneTowerOf(state, 0)?.framesLeft).toBe(framesLeft - 10);

      // A ball on the top clone is only deflected, never spiked.
      ballOn(state, topOf(state));
      const touch = run(state, 1, hold(Button.Hit), true);
      expect(touchesIn(touch.events)).toEqual([
        expect.objectContaining({ type: 'deflect', side: 0 }),
      ]);
    });

    it('Storm Wind doesn’t move the tower', () => {
      const start = towerMatch((s) => {
        s.effects.push({ kind: 'stormWind', owner: 1, framesLeft: 300, dir: -1, accel: 0.5 });
      });
      const before = [start.players[0], ...clonesOf(start)].map((b) => ({ x: b.x, y: b.y }));
      const { state } = run(start, 30, idle);
      const after = [state.players[0], ...clonesOf(state)].map((b) => ({ x: b.x, y: b.y }));
      expect(after).toEqual(before);
    });
  });
});
