import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../characters/roster.ts';
import { NET_CENTER_X } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { hitboxCentreY } from '../systems/ball-physics.ts';
import { spikeVelocity } from '../systems/ball.ts';
import { feetRangeX, floorYOf, netTopYOf } from '../systems/court.ts';
import { isSkillArmed } from '../systems/effects.ts';
import { liveMatch } from '../test-support.ts';
import type { BallState, CharacterId, PlayerState, SimState } from '../index.ts';
import { cooldownFramesOf, skillConditionMet } from './activation.ts';
import { perchOf } from './roosters-perch.ts';
import { isClawStunned, knockbackOn } from './tiger-claw.ts';

const tigerSkill = CHARACTERS.tiger.skill;
if (tigerSkill.id !== 'tigerClaw') throw new Error('the Tiger should have Tiger Claw');
const spec = tigerSkill;
const COOLDOWN_FRAMES = cooldownFramesOf(spec);
/** The whole lock: the shove, then the stun. */
const LOCK_FRAMES = spec.knockbackFrames + spec.immobilizeFrames;
/** Where the receiver starts, near enough the net that the full shove fits in their court. */
const RECEIVER_X = 460;

/** Out of everyone's reach, high on the left: re-placed every frame so the rally never ends. */
const PARKED_BALL: BallState = { x: 100, y: 40, vx: 0, vy: 0, isPowered: false };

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
const pressSkill: Inputs = () => [inputOf(Button.Skill), NO_INPUT];

/** A live match with a charged Tiger on the left. */
function tigerMatch(opponent: CharacterId = 'ox'): SimState {
  const state = liveMatch('tiger', opponent);
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...PARKED_BALL };
  return state;
}

/** A Tiger with the claw armed. */
function armedMatch(opponent: CharacterId = 'ox'): SimState {
  const { state } = run(tigerMatch(opponent), 1, pressSkill);
  expect(isSkillArmed(state, 0)).toBe(true);
  return state;
}

/** Puts the ball still on `p`'s hitbox centre, so they touch it next frame. */
function ballOn(state: SimState, p: PlayerState): void {
  state.ball = { x: p.x, y: hitboxCentreY(p), vx: 0, vy: 0, isPowered: false };
}

/** The Tiger in the air with a spike armed and the ball on its hitbox: it spikes next frame. */
function readyToSpike(state: SimState): void {
  const tiger = state.players[0];
  tiger.x = 300;
  tiger.y = 300;
  tiger.vy = 0;
  tiger.isAirborne = true;
  tiger.spikeFrames = 5;
  ballOn(state, tiger);
}

/** Steps one frame with the ball free (the touch frame). */
const touch = (state: SimState, inputs: Inputs = idle): Run => run(state, 1, inputs, true);

/** A claw ball in play that the right player (the Tiger's opponent) touches next frame. */
function clawBallAt(opponent: CharacterId, place?: (s: SimState) => void): SimState {
  const start = armedMatch(opponent);
  readyToSpike(start);
  const { state } = touch(start);
  expect(state.effects.some((e) => e.kind === 'clawBall')).toBe(true);
  state.players[0].spikeFrames = 0;
  place?.(state);
  ballOn(state, state.players[1]);
  return state;
}

describe('Tiger Claw (Tiger)', () => {
  it('is a 2 / 4 / 3 Tiger with an 18 s cooldown', () => {
    expect(CHARACTERS.tiger.stats).toEqual({ speed: 2, power: 4, size: 3 });
    expect(spec.cooldownSec).toBe(18);
  });

  describe('arming', () => {
    it('arms on the ground with the ball on either side, and the ring is never grey', () => {
      for (const ballX of [200, 600]) {
        const start = tigerMatch();
        start.ball.x = ballX;
        expect(skillConditionMet(start, 0)).toBe(true);
        const { state, events } = run(start, 1, pressSkill, true);
        expect(state.effects).toContainEqual(expect.objectContaining({ kind: 'clawArmed' }));
        expect(isSkillArmed(state, 0)).toBe(true);
        expect(events).toContainEqual(
          expect.objectContaining({ type: 'skillFire', skill: 'tigerClaw' }),
        );
      }
    });

    it('arms in the air', () => {
      const { state: airborne } = run(tigerMatch(), 3, () => [inputOf(Button.Up), NO_INPUT]);
      expect(airborne.players[0].isAirborne).toBe(true);
      const { state } = run(airborne, 1, pressSkill);
      expect(isSkillArmed(state, 0)).toBe(true);
    });

    it('does nothing outside a live rally and keeps the charge', () => {
      const start = tigerMatch();
      start.phase = { kind: 'serve', framesLeft: 100 };
      const { state } = run(start, 1, pressSkill);
      expect(isSkillArmed(state, 0)).toBe(false);
      expect(state.players[0].skillCooldownFrames).toBe(0);
    });

    it('does nothing when pressed again while armed', () => {
      const armed = armedMatch();
      const { state, events } = run(armed, 2, (i) => [
        i === 1 ? inputOf(Button.Skill) : NO_INPUT,
        NO_INPUT,
      ]);
      expect(state.effects.filter((e) => e.kind === 'clawArmed')).toHaveLength(1);
      expect(events.some((e) => e.type === 'skillCast')).toBe(false);
    });

    it('holds the cooldown while armed', () => {
      const { state } = run(armedMatch(), 120, idle);
      expect(isSkillArmed(state, 0)).toBe(true);
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
    });
  });

  describe('the claw spike', () => {
    it('is the next spike: ×1.5 speed with extra drop, aimed with the held direction', () => {
      const start = armedMatch();
      readyToSpike(start);
      const aim = inputOf(Button.Right, Button.Down);
      const { state, events } = touch(start, () => [aim, NO_INPUT]);
      const expected = spikeVelocity(
        state.players[0],
        { x: 1, up: false, down: true },
        { speedScale: spec.spikeSpeedScale, dropBoost: spec.spikeDropBoost },
      );
      expect(state.ball.vx).toBeCloseTo(expected.vx, 9);
      expect(state.ball.vy).toBeCloseTo(expected.vy, 9);
      const normal = spikeVelocity(state.players[0], { x: 1, up: false, down: true });
      expect(state.ball.vx).toBeCloseTo(normal.vx * 1.5, 9);
      expect(state.ball.vy).toBeCloseTo(normal.vy * 1.5 + 4, 9);
      expect(events).toContainEqual(expect.objectContaining({ type: 'clawSpike', side: 0 }));
      expect(isSkillArmed(state, 0)).toBe(false);
      expect(state.effects).toContainEqual(expect.objectContaining({ kind: 'clawBall', owner: 0 }));
    });

    it('starts the cooldown when the claw spike is hit', () => {
      const start = armedMatch();
      readyToSpike(start);
      const { state: spiked } = touch(start);
      const { state } = run(spiked, 10, idle);
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 10);
    });

    it('stays armed through bumps', () => {
      const start = armedMatch();
      ballOn(start, start.players[0]);
      const { state, events } = touch(start);
      expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 0 }));
      expect(isSkillArmed(state, 0)).toBe(true);
      expect(state.effects.some((e) => e.kind === 'clawBall')).toBe(false);
    });

    it('is one claw per charge: the spike after it is a normal one', () => {
      const start = armedMatch();
      readyToSpike(start);
      const { state: clawed } = touch(start);
      const again = run(clawed, 20, idle).state;
      again.effects = again.effects.filter((e) => e.kind !== 'clawBall');
      readyToSpike(again);
      const { state, events } = touch(again);
      const normal = spikeVelocity(state.players[0], { x: 0, up: false, down: false });
      expect(state.ball.vx).toBeCloseTo(normal.vx, 9);
      expect(state.ball.vy).toBeCloseTo(normal.vy, 9);
      expect(events.some((e) => e.type === 'clawSpike')).toBe(false);
    });
  });

  describe('knockback', () => {
    it('uses the tuned numbers: 240 px over 18 frames, then 30 frames stunned', () => {
      expect(spec.knockbackPx).toBe(240);
      expect(spec.knockbackFrames).toBe(18);
      expect(spec.immobilizeFrames).toBe(30);
    });

    it('lets the first opponent touch bump normally, then shoves them back and stuns them', () => {
      const start = clawBallAt('ox', (s) => {
        s.players[1].x = RECEIVER_X;
      });
      const { state: touched, events } = touch(start);
      expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 1 }));
      expect(events).toContainEqual(expect.objectContaining({ type: 'clawKnockback', side: 1 }));
      expect(touched.effects.some((e) => e.kind === 'clawBall')).toBe(false);
      const x0 = touched.players[1].x;

      // Held buttons are ignored for the whole lock: it can't run back to the net, jump or dive.
      const { states } = run(touched, LOCK_FRAMES, () => [
        NO_INPUT,
        inputOf(Button.Left, Button.Up, Button.Hit),
      ]);
      const shoved = states[spec.knockbackFrames - 1];
      expect(shoved?.players[1].x).toBeCloseTo(x0 + spec.knockbackPx, 9);
      expect(shoved && isClawStunned(shoved, 1)).toBe(true);
      for (const s of states.slice(0, spec.knockbackFrames - 1)) {
        expect(isClawStunned(s, 1)).toBe(false);
      }
      // Stunned where the shove left it.
      for (const s of states.slice(spec.knockbackFrames)) {
        expect(s.players[1].x).toBeCloseTo(x0 + spec.knockbackPx, 9);
        expect(s.players[1].isAirborne).toBe(false);
        expect(s.players[1].dive).toBeNull();
        expect(s.players[1].spikeFrames).toBe(0);
      }
      const last = states[LOCK_FRAMES - 1];
      expect(last && knockbackOn(last, 1)).toBeUndefined();

      // Free again on frame 49.
      const { state: free } = run(last ?? touched, 1, () => [NO_INPUT, inputOf(Button.Left)]);
      expect(free.players[1].x).toBeLessThan(x0 + spec.knockbackPx);
    });

    it('lets an airborne receiver fall and land during the stun, then stay put', () => {
      const start = clawBallAt('ox', (s) => {
        s.players[1].x = RECEIVER_X;
        s.players[1].y = 300;
        s.players[1].vy = -10;
        s.players[1].isAirborne = true;
      });
      const { state: touched } = touch(start);
      const { states } = run(touched, LOCK_FRAMES, () => [NO_INPUT, inputOf(Button.Up)]);
      const last = states.at(-1);
      expect(last?.players[1].isAirborne).toBe(false);
      expect(last?.players[1].y).toBe(last && floorYOf(last, 1));
      expect(last?.players[1].x).toBeCloseTo(RECEIVER_X + spec.knockbackPx, 9);
    });

    it('is clamped to the court', () => {
      const start = clawBallAt('ox', (s) => {
        s.players[1].x = 760;
      });
      const { state: touched } = touch(start);
      const { state } = run(touched, LOCK_FRAMES, idle);
      expect(state.players[1].x).toBe(feetRangeX(state, state.players[1]).max);
    });

    it('stays inside a court the Ox shrank', () => {
      const start = clawBallAt('ox', (s) => {
        // The Ox's Plow has pulled the net toward the Ox (on the right).
        s.net.x = 600;
        s.effects.push({ kind: 'plow', owner: 1, framesLeft: 200, targetX: 600, slideSpeed: 8.5 });
        s.players[1].x = 700;
      });
      const { state: touched } = touch(start);
      const { states } = run(touched, LOCK_FRAMES, idle);
      for (const s of states) {
        const range = feetRangeX(s, s.players[1]);
        expect(s.players[1].x).toBeGreaterThanOrEqual(range.min);
        expect(s.players[1].x).toBeLessThanOrEqual(range.max);
      }
    });

    it('rides a Goat’s raised floor', () => {
      const start = clawBallAt('goat', (s) => {
        s.effects.push({
          kind: 'mountain',
          owner: 1,
          framesLeft: 200,
          totalFrames: 300,
          rampFrames: 18,
          heightPx: 45,
        });
        s.players[1].x = RECEIVER_X;
        s.players[1].y = floorYOf(s, 1);
      });
      const { state: touched } = touch(start);
      const { states } = run(touched, LOCK_FRAMES, idle);
      for (const s of states) {
        expect(s.players[1].y).toBe(floorYOf(s, 1));
        expect(s.players[1].isAirborne).toBe(false);
      }
      expect(states.at(-1)?.players[1].x).toBeCloseTo(RECEIVER_X + spec.knockbackPx, 9);
    });

    it('only locks a perched Rooster, for the whole lock: it stays on the post', () => {
      const start = clawBallAt('rooster', (s) => {
        s.effects.push({ kind: 'perch', owner: 1, framesLeft: 300, stage: 'perched' });
        s.players[1].x = NET_CENTER_X;
        s.players[1].y = netTopYOf(s);
      });
      const { state: touched, events } = touch(start);
      expect(events).toContainEqual(expect.objectContaining({ type: 'clawKnockback', side: 1 }));
      const { states } = run(touched, LOCK_FRAMES, () => [NO_INPUT, inputOf(Button.Up)]);
      expect(states).toHaveLength(LOCK_FRAMES);
      for (const s of states) {
        expect(perchOf(s, 1)?.stage).toBe('perched');
        expect(s.players[1].x).toBe(NET_CENTER_X);
        // Jump is held but ignored.
        expect(s.players[1].isAirborne).toBe(false);
      }
      // The lock ends: the held jump goes off.
      const { state } = run(states.at(-1) ?? touched, 1, () => [NO_INPUT, inputOf(Button.Up)]);
      expect(state.players[1].isAirborne).toBe(true);
    });

    it('overlaps with Stone Gaze: a statue is shoved and stays a statue', () => {
      const start = clawBallAt('snake', (s) => {
        s.players[1].x = RECEIVER_X;
        s.players[1].stoneFrames = 30;
      });
      const { state: touched, events } = touch(start);
      expect(events).toContainEqual(expect.objectContaining({ type: 'deflect', side: 1 }));
      const { state: shoved } = run(touched, spec.knockbackFrames, idle);
      expect(shoved.players[1].x).toBeCloseTo(RECEIVER_X + spec.knockbackPx, 9);
      expect(shoved.players[1].stoneFrames).toBe(30 - 1 - spec.knockbackFrames);
      // The statue thaws during the stun; the stun still runs to its end.
      const { state } = run(shoved, spec.immobilizeFrames, idle);
      expect(state.players[1].stoneFrames).toBe(0);
      expect(state.players[1].x).toBeCloseTo(RECEIVER_X + spec.knockbackPx, 9);
      expect(knockbackOn(state, 1)).toBeUndefined();
    });

    it('lets a knocked-back player be petrified, and both run out on their own clocks', () => {
      const start = clawBallAt('snake', (s) => {
        s.players[1].x = RECEIVER_X;
      });
      const { state: touched } = touch(start);
      touched.players[1].stoneFrames = 60;
      const { state: locked } = run(touched, LOCK_FRAMES, idle);
      expect(locked.players[1].x).toBeCloseTo(RECEIVER_X + spec.knockbackPx, 9);
      expect(knockbackOn(locked, 1)).toBeUndefined();
      expect(locked.players[1].stoneFrames).toBe(60 - LOCK_FRAMES);
      const { state } = run(locked, 60 - LOCK_FRAMES, idle);
      expect(state.players[1].stoneFrames).toBe(0);
    });

    it('does nothing when the Tiger touches its own claw ball', () => {
      const start = armedMatch();
      readyToSpike(start);
      const { state: clawed } = touch(start);
      const again = run(clawed, 20, idle).state;
      ballOn(again, again.players[0]);
      const { state, events } = touch(again);
      expect(state.effects.some((e) => e.kind === 'clawBall')).toBe(false);
      expect(events.some((e) => e.type === 'clawKnockback')).toBe(false);
    });

    it('needs a touch: a claw ball nobody touches knocks nobody back', () => {
      const start = armedMatch();
      readyToSpike(start);
      const { state: clawed } = touch(start);
      const { states } = run(clawed, 30, idle);
      expect(states.every((s) => knockbackOn(s, 1) === undefined)).toBe(true);
    });
  });

  describe('end of the rally', () => {
    it('uses up an unspent arm, and the cooldown runs in the next rally', () => {
      const state = armedMatch();
      startRound(state);
      expect(isSkillArmed(state, 0)).toBe(false);
      state.phase = { kind: 'play' };
      const { state: later } = run(state, 10, idle);
      expect(later.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 10);
    });

    it('ends the claw ball and the knockback', () => {
      const start = clawBallAt('ox', (s) => {
        s.players[1].x = RECEIVER_X;
      });
      const { state } = touch(start);
      expect(knockbackOn(state, 1)).toBeDefined();
      startRound(state);
      expect(state.effects.some((e) => e.kind.startsWith('claw'))).toBe(false);
    });

    it('ends the stun at once', () => {
      const start = clawBallAt('ox', (s) => {
        s.players[1].x = RECEIVER_X;
      });
      const { state: touched } = touch(start);
      const { state } = run(touched, spec.knockbackFrames + 5, idle);
      expect(isClawStunned(state, 1)).toBe(true);
      startRound(state);
      expect(knockbackOn(state, 1)).toBeUndefined();
      expect(isClawStunned(state, 1)).toBe(false);
    });
  });
});
