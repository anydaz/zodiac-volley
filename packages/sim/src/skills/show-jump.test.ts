import { describe, expect, it } from 'vitest';

import { CHARACTER_IDS, CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { cloneState } from '../clone.ts';
import { BALL_RADIUS, GROUND_Y, NET_CENTER_X, NET_HALF_WIDTH, WORLD_WIDTH } from '../constants.ts';
import type { SimEvent } from '../events.ts';
import { hashState } from '../hash.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from '../input.ts';
import { startRound } from '../match.ts';
import { step } from '../step.ts';
import { feetRangeX, floorYOf, netTopYOf } from '../systems/court.ts';
import { liveMatch } from '../test-support.ts';
import { secToFrames } from '../time.ts';
import type { BallState, CharacterId, PlayerState, SimState } from '../index.ts';
import { cooldownFramesOf, skillConditionMet } from './activation.ts';
import { hairCloneTowerOf, TOWER_SPEED_SCALE } from './hair-clone.ts';
import { perchOf } from './roosters-perch.ts';
import { fenceBodyHalfOf, fenceBoxOn, showFenceOn, type FenceBox } from './show-jump.ts';

const horseSkill = CHARACTERS.horse.skill;
if (horseSkill.id !== 'showJump') throw new Error('the Horse should have Show Jump');
const spec = horseSkill;
const COOLDOWN_FRAMES = cooldownFramesOf(spec);
const FENCE_FRAMES = secToFrames(spec.durationSec);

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
const horse =
  (input: (i: number) => InputFrame): Inputs =>
  (i) => [input(i), NO_INPUT];
const opponent =
  (input: (i: number) => InputFrame): Inputs =>
  (i) => [NO_INPUT, input(i)];
const pressSkillFirst = horse((i) => (i === 0 ? inputOf(Button.Skill) : NO_INPUT));
const opponentSkillFirst = opponent((i) => (i === 0 ? inputOf(Button.Skill) : NO_INPUT));
/** The opponent jumps on the first frame and runs left (toward the net) throughout. */
const jumpLeft: Inputs = opponent((i) =>
  i === 0 ? inputOf(Button.Up, Button.Left) : inputOf(Button.Left),
);
const opponentHolds = (...buttons: Button[]): Inputs => opponent(() => inputOf(...buttons));

/** A live match with a charged Horse on the left. */
function horseMatch(rival: CharacterId = 'ox'): SimState {
  const state = liveMatch('horse', rival);
  state.players[0].skillCooldownFrames = 0;
  state.ball = { ...PARKED_BALL };
  return state;
}

/** Casts and runs the wind-up: the fence has just landed (that frame is its first). */
function fencedMatch(rival: CharacterId = 'ox', setup?: (s: SimState) => void): SimState {
  const start = horseMatch(rival);
  setup?.(start);
  const { state } = run(start, spec.windupFrames + 1, pressSkillFirst);
  expect(showFenceOn(state, 1)).toBeDefined();
  return state;
}

/** The fence on the opponent's court; fails the test if there is none. */
function boxOf(state: SimState): FenceBox {
  const box = fenceBoxOn(state, 1);
  if (!box) throw new Error('expected a fence');
  return box;
}

/** How close a player's centre can come to the fence's centre without touching it. */
const reachOf = (box: FenceBox, p: PlayerState): number => box.halfWidth + fenceBodyHalfOf(p);

/** True if `p`'s feet are inside the fence (beside its centre and below its top pole). */
const isInsideFence = (state: SimState, p: PlayerState): boolean => {
  const box = fenceBoxOn(state, p.side);
  if (!box) return false;
  return Math.abs(p.x - box.x) < reachOf(box, p) - 1e-9 && p.y > box.topY + 1e-9;
};

/** Every body on the opponent's side: the player, and a Monkey tower's clones. */
const opponentBodies = (state: SimState): readonly PlayerState[] => [
  state.players[1],
  ...(hairCloneTowerOf(state, 1)?.clones ?? []),
];

/**
 * Where to start a run-up jump (holding toward the fence from the wall side) so the feet are
 * over the top pole for the whole crossing, or `null` if the jump can't carry the body across.
 * `speedScale`: a Monkey tower walks slower.
 */
function runUpStartX(p: PlayerState, box: FenceBox, speedScale = 1): number | null {
  const { jumpVelocity, runSpeed } = physicsOf(p.character);
  const height = box.floorY - box.topY;
  // Frames after take-off when the feet are above the top pole (gravity is applied the same
  // frame the jump starts, then the body moves).
  let vy = jumpVelocity;
  let rise = 0;
  let first = -1;
  let last = -1;
  for (let n = 1; vy < 0 || rise > 0; n++) {
    vy += 0.75;
    rise -= vy;
    if (rise >= height) {
      if (first < 0) first = n;
      last = n;
    }
  }
  const speed = runSpeed * speedScale;
  // The body must be clear of the fence on the last frame below the pole on each side.
  if (first < 0 || speed * (last - first + 2) < 2 * reachOf(box, p)) return null;
  return box.x + (speed * (first - 1 + last + 1)) / 2;
}

const bonks = (events: readonly SimEvent[]): SimEvent[] =>
  events.filter((e) => e.type === 'fenceBonk');

/** Middle of the opponent's half (side 1), between the net's right edge and the wall. */
const middleOfRight = (netX: number): number => (netX + NET_HALF_WIDTH + WORLD_WIDTH) / 2;

describe('Show Jump (Horse)', () => {
  it('is a 5 / 2 / 2 Horse: 20 s cooldown, 18-frame wind-up, a 96 px fence for 5 s', () => {
    expect(CHARACTERS.horse.stats).toEqual({ speed: 5, power: 2, size: 2 });
    expect(spec).toMatchObject({
      cooldownSec: 20,
      windupFrames: 18,
      durationSec: 5,
      fenceHeightPx: 96,
    });
    expect(FENCE_FRAMES).toBe(300);
  });

  it('is lower than every animal’s jump', () => {
    for (const id of CHARACTER_IDS) {
      const { jumpVelocity } = physicsOf(id);
      // Peak height of a jump from the floor (player gravity 0.75 per frame).
      let y = 0;
      let vy = jumpVelocity;
      let peak = 0;
      while (vy < 0) {
        vy += 0.75;
        y += vy;
        peak = Math.min(peak, y);
      }
      expect(-peak, id).toBeGreaterThan(spec.fenceHeightPx);
    }
  });

  describe('cast and timing', () => {
    it('can be cast with the ball on either side', () => {
      const state = horseMatch();
      state.ball.x = 200;
      expect(skillConditionMet(state, 0)).toBe(true);
      state.ball.x = 600;
      expect(skillConditionMet(state, 0)).toBe(true);
      for (const ballX of [200, 600]) {
        const start = horseMatch();
        start.ball = { x: ballX, y: 40, vx: 0, vy: 0, isPowered: false };
        const { state: after, events } = run(start, spec.windupFrames + 1, pressSkillFirst, true);
        expect(showFenceOn(after, 1), `ball at ${ballX}`).toBeDefined();
        expect(events).toContainEqual(
          expect.objectContaining({ type: 'skillFire', side: 0, skill: 'showJump' }),
        );
      }
    });

    it('can be cast in the air', () => {
      const start = horseMatch();
      const jumped = run(
        start,
        3,
        horse(() => inputOf(Button.Up)),
      ).state;
      expect(jumped.players[0].isAirborne).toBe(true);
      const { state } = run(
        jumped,
        spec.windupFrames + 1,
        horse((i) => (i === 0 ? inputOf(Button.Skill) : NO_INPUT)),
      );
      expect(showFenceOn(state, 1)).toBeDefined();
    });

    for (const phase of [
      { kind: 'serve', framesLeft: 100 },
      { kind: 'point', framesLeft: 100, scorer: 1 },
    ] as const) {
      it(`does nothing in the ${phase.kind} phase and keeps the charge`, () => {
        const start = horseMatch();
        start.phase = { ...phase };
        const { state, events } = run(start, spec.windupFrames + 2, pressSkillFirst);
        expect(state.effects.some((e) => e.kind === 'showFence')).toBe(false);
        expect(state.players[0].skillCooldownFrames).toBe(0);
        expect(state.players[0].castFrames).toBe(0);
        expect(events.some((e) => e.type === 'skillCast')).toBe(false);
      });
    }

    it('lands in the middle of the opponent’s half after the 18-frame wind-up, on their floor', () => {
      const { states, events } = run(horseMatch(), spec.windupFrames + 1, pressSkillFirst);
      expect(events).toContainEqual(
        expect.objectContaining({
          type: 'skillCast',
          side: 0,
          skill: 'showJump',
          windupFrames: 18,
        }),
      );
      for (const s of states.slice(0, -1)) expect(showFenceOn(s, 1)).toBeUndefined();
      const castFrame = events.find((e) => e.type === 'skillCast')?.frame ?? -1;
      const fireFrame = events.find((e) => e.type === 'skillFire')?.frame ?? -1;
      expect(fireFrame - castFrame).toBe(spec.windupFrames);
      const landed = states.at(-1) as SimState;
      const box = boxOf(landed);
      expect(box.x).toBe(middleOfRight(NET_CENTER_X));
      expect(box.floorY).toBe(GROUND_Y);
      expect(box.topY).toBe(GROUND_Y - spec.fenceHeightPx);
      expect(box.halfWidth).toBe(spec.fenceHalfWidthPx);
      // Only on the opponent's court, never on the Horse's own.
      expect(fenceBoxOn(landed, 0)).toBeNull();
    });

    it('lands on the Horse’s opponent’s court when the Horse plays on the right', () => {
      const start = liveMatch('ox', 'horse');
      start.players[1].skillCooldownFrames = 0;
      start.ball = { ...PARKED_BALL };
      const { state } = run(start, spec.windupFrames + 1, opponentSkillFirst);
      const box = fenceBoxOn(state, 0);
      expect(box?.x).toBe((NET_CENTER_X - NET_HALF_WIDTH) / 2);
      expect(fenceBoxOn(state, 1)).toBeNull();
    });

    it('follows the net when an Ox’s Plow slides it, every frame', () => {
      const start = fencedMatch('ox');
      start.players[1].skillCooldownFrames = 0;
      // Keep the Ox off the fence's path so only the fence is watched.
      start.players[1].x = 780;
      const { states } = run(start, 120, opponentSkillFirst);
      expect(states.some((s) => s.net.x !== NET_CENTER_X)).toBe(true);
      for (const s of states) expect(boxOf(s).x).toBe(middleOfRight(s.net.x));
    });

    it('rises and falls with a Goat’s Mountain under it', () => {
      const start = fencedMatch('goat');
      start.players[1].skillCooldownFrames = 0;
      // Every frame the fence stands, up and through the ramp.
      const { states } = run(start, FENCE_FRAMES - 2, opponentSkillFirst);
      expect(states.some((s) => floorYOf(s, 1) < GROUND_Y)).toBe(true);
      for (const s of states) {
        const box = boxOf(s);
        expect(box.floorY).toBe(floorYOf(s, 1));
        expect(box.topY).toBe(floorYOf(s, 1) - spec.fenceHeightPx);
      }
    });

    it('stands for 300 live frames holding the cooldown, then goes with a puff', () => {
      const landed = fencedMatch();
      // The landing frame is the first of the 300.
      expect(landed.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
      const box = boxOf(landed);
      const { states, events } = run(landed, FENCE_FRAMES - 1, idle);
      const beforeEnd = states.at(-2) as SimState;
      expect(showFenceOn(beforeEnd, 1)).toBeDefined();
      expect(beforeEnd.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
      const last = states.at(-1) as SimState;
      expect(showFenceOn(last, 1)).toBeUndefined();
      expect(events.filter((e) => e.type === 'fenceVanish')).toEqual([
        expect.objectContaining({ type: 'fenceVanish', side: 0, x: box.x, y: box.floorY }),
      ]);
      expect(last.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 1);
      const { state } = run(last, 10, idle);
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES - 11);
    });

    it('holds the cooldown through the wind-up too', () => {
      const { states } = run(horseMatch(), spec.windupFrames + 1, pressSkillFirst);
      for (const s of states) expect(s.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
    });

    it('can’t be cast again while it stands', () => {
      const landed = fencedMatch();
      const { state, events } = run(
        landed,
        30,
        horse(() => inputOf(Button.Skill)),
      );
      expect(events.some((e) => e.type === 'skillCast')).toBe(false);
      expect(state.effects.filter((e) => e.kind === 'showFence')).toHaveLength(1);
      expect(state.players[0].castFrames).toBe(0);
    });

    it('ends at once when the rally ends, with a puff', () => {
      const landed = fencedMatch();
      landed.phase = { kind: 'point', framesLeft: 60, scorer: 0 };
      const { state, events } = run(landed, 1, idle);
      expect(showFenceOn(state, 1)).toBeUndefined();
      expect(events.filter((e) => e.type === 'fenceVanish')).toHaveLength(1);
      // The cooldown starts with the next rally, not before.
      expect(state.players[0].skillCooldownFrames).toBe(COOLDOWN_FRAMES);
    });

    it('ends with the rally when the ball lands', () => {
      const landed = fencedMatch();
      landed.ball = { x: 300, y: GROUND_Y - 30, vx: 0, vy: 10, isPowered: false };
      landed.players[0].x = 60;
      const { state, events } = run(landed, 3, idle, true);
      expect(events).toContainEqual(expect.objectContaining({ type: 'point' }));
      expect(showFenceOn(state, 1)).toBeUndefined();
      expect(events.filter((e) => e.type === 'fenceVanish')).toHaveLength(1);
    });

    it('is cleared when the next rally is set up, even mid wind-up', () => {
      for (const frames of [4, spec.windupFrames + 10]) {
        const state = run(horseMatch(), frames, pressSkillFirst).state;
        startRound(state);
        expect(state.effects.some((e) => e.kind === 'showFence')).toBe(false);
        const { state: served } = run(state, 80, idle);
        expect(served.effects.some((e) => e.kind === 'showFence')).toBe(false);
      }
    });
  });

  describe('players', () => {
    it('stops an opponent walking into it from the wall side, with one bonk', () => {
      const landed = fencedMatch('ox');
      const box = boxOf(landed);
      const { states, events } = run(landed, 120, opponentHolds(Button.Left));
      const ox = states.at(-1)?.players[1] as PlayerState;
      expect(ox.x).toBeCloseTo(box.x + reachOf(box, ox));
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
      // Leaning on it again is not another bonk.
      expect(bonks(events)).toEqual([expect.objectContaining({ side: 0 })]);
    });

    it('stops an opponent walking into it from the net side', () => {
      const landed = fencedMatch('rat');
      landed.players[1].x = 450;
      const box = boxOf(landed);
      const { states, events } = run(landed, 120, opponentHolds(Button.Right));
      const rat = states.at(-1)?.players[1] as PlayerState;
      expect(rat.x).toBeCloseTo(box.x - reachOf(box, rat));
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
      expect(bonks(events)).toHaveLength(1);
    });

    it('stops a dive and ends it', () => {
      const landed = fencedMatch('rat');
      const box = boxOf(landed);
      landed.players[1].x = box.x + reachOf(box, landed.players[1]) + 15;
      const { states, events } = run(
        landed,
        30,
        opponent((i) => (i === 0 ? inputOf(Button.Left, Button.Hit) : NO_INPUT)),
      );
      expect(events).toContainEqual(expect.objectContaining({ type: 'dive', side: 1 }));
      expect(bonks(events)).toHaveLength(1);
      const last = states.at(-1)?.players[1] as PlayerState;
      expect(last.dive).toBeNull();
      expect(last.x).toBeCloseTo(box.x + reachOf(box, last));
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
    });

    it('bonks and stops a jump too low to clear it', () => {
      const landed = fencedMatch('ox');
      const box = boxOf(landed);
      const ox = landed.players[1];
      // Mid-air with the feet below the top pole, right beside it, moving in.
      ox.x = box.x + reachOf(box, ox) + 2;
      ox.y = box.topY + 30;
      ox.vy = 0;
      ox.isAirborne = true;
      const { states, events } = run(landed, 40, opponentHolds(Button.Left));
      expect(bonks(events)).toHaveLength(1);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
      const after = states.at(-1)?.players[1] as PlayerState;
      expect(after.isAirborne).toBe(false);
      expect(after.x).toBeCloseTo(box.x + reachOf(box, after));
    });

    for (const id of CHARACTER_IDS.filter((c) => c !== 'horse')) {
      it(`lets a ${id} clear it with a run-up jump, feet over the top pole`, () => {
        const landed = fencedMatch(id);
        const box = boxOf(landed);
        const p = landed.players[1];
        const startX = runUpStartX(p, box);
        expect(startX, 'the jump is long and high enough to clear it').not.toBeNull();
        p.x = startX ?? 0;
        const { states, events } = run(landed, 90, jumpLeft);
        expect(bonks(events)).toEqual([]);
        for (const s of states) {
          const body = s.players[1];
          expect(isInsideFence(s, body)).toBe(false);
          if (Math.abs(body.x - box.x) < reachOf(box, body)) {
            expect(body.y).toBeLessThanOrEqual(box.topY);
          }
        }
        expect(states.at(-1)?.players[1].x).toBeLessThan(box.x - reachOf(box, p));
      });
    }

    it('slides a player who lands on top off to the side of their centre, with a bonk', () => {
      for (const offset of [6, -6, 0]) {
        const landed = fencedMatch('ox');
        const box = boxOf(landed);
        const ox = landed.players[1];
        ox.x = box.x + offset;
        ox.y = box.topY - 30;
        ox.vy = 1;
        ox.isAirborne = true;
        const { states, events } = run(landed, 60, idle);
        for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
        const after = states.at(-1)?.players[1] as PlayerState;
        expect(after.isAirborne, `offset ${offset}`).toBe(false);
        expect(after.y).toBe(GROUND_Y);
        const dir = offset < 0 ? -1 : 1;
        expect(after.x).toBeCloseTo(box.x + dir * reachOf(box, after));
        expect(bonks(events)).toHaveLength(1);
      }
    });

    it('never leaves anyone inside it through a busy rally of moves', () => {
      const pattern = [Button.Left, Button.Right, Button.Up, Button.Hit, Button.Down] as const;
      for (const id of CHARACTER_IDS) {
        const landed = fencedMatch(id);
        // A fixed scramble: runs, jumps and dives in both directions near the fence.
        const scramble: Inputs = opponent((i) => {
          const a = pattern[(i * 7) % pattern.length] ?? Button.Left;
          const b = pattern[(i * 3 + 1) % pattern.length] ?? Button.Right;
          return (i >> 3) % 2 === 0 ? inputOf(a, Button.Left) : inputOf(b, Button.Right);
        });
        const { states } = run(landed, FENCE_FRAMES - 1, scramble);
        for (const s of states) expect(isInsideFence(s, s.players[1]), id).toBe(false);
      }
    });

    it('doesn’t block the Horse’s own players or its side of the court', () => {
      const landed = fencedMatch('ox');
      const box = boxOf(landed);
      // A Horse standing where the fence would be on its own court is not pushed.
      landed.players[0].x = WORLD_WIDTH - box.x;
      const { state, events } = run(landed, 1, idle);
      expect(state.players[0].x).toBe(WORLD_WIDTH - box.x);
      expect(bonks(events)).toEqual([]);
    });

    describe('a Monkey tower', () => {
      /** Horse vs Monkey: the Monkey stacks its tower, then the fence lands. */
      function towerAndFence(monkeyX: number): SimState {
        const start = horseMatch('monkey');
        start.players[1].skillCooldownFrames = 0;
        start.players[1].x = monkeyX;
        const { state } = run(start, spec.windupFrames + 1, (i) => [
          i === 0 ? inputOf(Button.Skill) : NO_INPUT,
          i === 0 ? inputOf(Button.Skill) : NO_INPUT,
        ]);
        expect(hairCloneTowerOf(state, 1)).toBeDefined();
        expect(showFenceOn(state, 1)).toBeDefined();
        return state;
      }

      it('walks into it and stops, clones and all', () => {
        const start = towerAndFence(740);
        const box = boxOf(start);
        const { states, events } = run(start, 150, opponentHolds(Button.Left));
        const last = states.at(-1) as SimState;
        expect(hairCloneTowerOf(last, 1)).toBeDefined();
        const monkey = last.players[1];
        expect(monkey.x).toBeCloseTo(box.x + reachOf(box, monkey));
        for (const clone of hairCloneTowerOf(last, 1)?.clones ?? []) expect(clone.x).toBe(monkey.x);
        for (const s of states) {
          for (const body of opponentBodies(s)) expect(isInsideFence(s, body)).toBe(false);
        }
        expect(bonks(events)).toHaveLength(1);
      });

      it('jumps over it as one, clones and all', () => {
        const start = towerAndFence(700);
        const box = boxOf(start);
        const startX = runUpStartX(start.players[1], box, TOWER_SPEED_SCALE);
        expect(startX, 'the tower’s jump is long and high enough to clear it').not.toBeNull();
        start.players[1].x = startX ?? 0;
        const { states, events } = run(start, 60, jumpLeft);
        for (const s of states) {
          for (const body of opponentBodies(s)) expect(isInsideFence(s, body)).toBe(false);
        }
        const last = states.at(-1) as SimState;
        expect(last.players[1].x).toBeLessThan(box.x);
        for (const clone of hairCloneTowerOf(last, 1)?.clones ?? []) {
          expect(clone.x).toBe(last.players[1].x);
        }
        expect(bonks(events)).toEqual([]);
      });

      it('lands on top and slides off, clones and all', () => {
        const start = towerAndFence(700);
        const box = boxOf(start);
        const monkey = start.players[1];
        monkey.x = box.x + 4;
        monkey.y = box.topY - 20;
        monkey.vy = 1;
        monkey.isAirborne = true;
        const { states } = run(start, 40, idle);
        for (const s of states) {
          for (const body of opponentBodies(s)) expect(isInsideFence(s, body)).toBe(false);
        }
        const last = states.at(-1) as SimState;
        expect(last.players[1].x).toBeCloseTo(box.x + reachOf(box, last.players[1]));
        expect(last.players[1].isAirborne).toBe(false);
      });
    });
  });

  describe('ball', () => {
    /** A fenced court with both players far from the fence and the ball's path. */
    function clearCourt(): SimState {
      const state = fencedMatch('ox');
      state.players[0].x = 60;
      state.players[1].x = 770;
      return state;
    }

    /** Fails if the ball ever overlaps the fence. */
    function expectNeverThrough(states: readonly SimState[]): void {
      for (const s of states) {
        const box = fenceBoxOn(s, 1);
        if (!box) continue;
        const overlaps =
          Math.abs(s.ball.x - box.x) < box.halfWidth + BALL_RADIUS - 1e-9 &&
          s.ball.y + BALL_RADIUS > box.topY + 1e-9;
        expect(overlaps, `frame ${s.frame}: ball at ${s.ball.x}, ${s.ball.y}`).toBe(false);
      }
    }

    it('bounces back off a stand when it comes from the wall side', () => {
      const start = clearCourt();
      const box = boxOf(start);
      start.ball = { x: box.x + 80, y: box.topY + 40, vx: -8, vy: -6, isPowered: true };
      const { states, events } = run(start, 12, idle, true);
      expectNeverThrough(states);
      expect(bonks(events)[0]).toMatchObject({ side: 0 });
      const after = states.at(-1) as SimState;
      expect(after.ball.vx).toBeGreaterThan(0);
      expect(after.ball.x).toBeGreaterThan(box.x);
      expect(after.ball.isPowered).toBe(false);
    });

    it('bounces back off a stand when it comes from the net side', () => {
      const start = clearCourt();
      const box = boxOf(start);
      start.ball = { x: box.x - 80, y: box.topY + 40, vx: 8, vy: -6, isPowered: false };
      const { states, events } = run(start, 12, idle, true);
      expectNeverThrough(states);
      expect(bonks(events)).not.toHaveLength(0);
      expect((states.at(-1) as SimState).ball.vx).toBeLessThan(0);
    });

    it('bounces up off the top pole and away from it', () => {
      for (const offset of [5, -5]) {
        const start = clearCourt();
        const box = boxOf(start);
        start.ball = { x: box.x + offset, y: box.topY - 80, vx: 0, vy: 4, isPowered: false };
        const { states, events } = run(start, 30, idle, true);
        expectNeverThrough(states);
        expect(bonks(events)).not.toHaveLength(0);
        const bounced = states.find((s) => s.ball.vy < 0);
        expect(bounced, `offset ${offset}`).toBeDefined();
        expect(Math.sign(bounced?.ball.vx ?? 0)).toBe(Math.sign(offset));
      }
    });

    it('never rests on the top pole, even dropped dead centre', () => {
      const start = clearCourt();
      const box = boxOf(start);
      start.ball = { x: box.x, y: box.topY - 40, vx: 0, vy: 0, isPowered: false };
      const { states, events } = run(start, 240, idle, true);
      expectNeverThrough(states);
      // It rolls off and lands: the rally ends as normal.
      expect(events).toContainEqual(expect.objectContaining({ type: 'point', scorer: 0 }));
    });

    it('never passes through, however fast or from wherever it comes', () => {
      for (const vx of [-30, -18, -9, 9, 18, 30]) {
        for (const y of [GROUND_Y - 30, GROUND_Y - 60, GROUND_Y - 90]) {
          const start = clearCourt();
          const box = boxOf(start);
          start.ball = { x: box.x - Math.sign(vx) * 70, y, vx, vy: -2, isPowered: true };
          const { states } = run(start, 6, idle, true);
          expectNeverThrough(states);
          for (const s of states.slice(0, 3)) {
            expect(Math.sign(s.ball.x - box.x), `vx ${vx}, y ${y}`).toBe(-Math.sign(vx));
          }
        }
      }
    });

    it('lets play go on: a bounced ball is still live and can be played and scored', () => {
      const start = clearCourt();
      const box = boxOf(start);
      start.ball = { x: box.x + 70, y: box.topY + 30, vx: -10, vy: -4, isPowered: false };
      const { states, events } = run(start, 300, idle, true);
      expectNeverThrough(states);
      expect(bonks(events)).not.toHaveLength(0);
      const point = events.find((e) => e.type === 'point');
      expect(point).toBeDefined();
      // Before the point, the rally was live the whole time.
      const pointFrame = point?.frame ?? 0;
      for (const s of states.filter((x) => x.frame <= pointFrame)) {
        expect(s.phase.kind).toBe('play');
      }
    });

    it('is still touched and played by the opponent near the fence', () => {
      const start = clearCourt();
      const box = boxOf(start);
      const p = start.players[1];
      p.x = box.x + reachOf(box, p) + 30;
      start.ball = { x: p.x, y: GROUND_Y - 120, vx: 0, vy: 2, isPowered: false };
      const { events } = run(start, 20, idle, true);
      expect(events).toContainEqual(expect.objectContaining({ type: 'bump', side: 1 }));
    });
  });

  describe('other skills', () => {
    it('a perched Rooster sits on the post, then hops down clear of it', () => {
      const start = horseMatch('rooster');
      start.players[1].skillCooldownFrames = 0;
      const both = (i: number): readonly [InputFrame, InputFrame] => [
        i === 0 ? inputOf(Button.Skill) : NO_INPUT,
        i === 0 ? inputOf(Button.Skill) : NO_INPUT,
      ];
      const perchSpec = CHARACTERS.rooster.skill;
      if (perchSpec.id !== 'roostersPerch') throw new Error('the Rooster should have its Perch');
      const { state: both0 } = run(start, spec.windupFrames + 1, both);
      expect(showFenceOn(both0, 1)).toBeDefined();
      expect(perchOf(both0, 1)?.stage).toBe('perched');
      const { states } = run(both0, FENCE_FRAMES - 1, idle);
      for (const s of states) {
        expect(isInsideFence(s, s.players[1])).toBe(false);
        if (perchOf(s, 1)?.stage === 'perched') {
          expect(s.players[1]).toMatchObject({ x: s.net.x, y: netTopYOf(s) });
        }
      }
      // The Perch outlasts the fence: the Rooster hops down after it is gone.
      const { state } = run(states.at(-1) as SimState, 200, idle);
      expect(perchOf(state, 1)).toBeUndefined();
      expect(state.players[1].y).toBe(GROUND_Y);
    });

    it('a Rooster hopping off the post onto a standing fence is moved clear of it', () => {
      const start = horseMatch('rooster');
      start.players[1].skillCooldownFrames = 0;
      const perched = run(start, 20, opponentSkillFirst).state;
      expect(perchOf(perched, 1)?.stage).toBe('perched');
      // Run the Perch out; cast the fence so it stands when the Rooster hops down.
      const perch = perchOf(perched, 1);
      if (perch) perch.framesLeft = spec.windupFrames + 5;
      const { states } = run(perched, 120, pressSkillFirst);
      expect(states.some((s) => showFenceOn(s, 1) !== undefined)).toBe(true);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
      expect(perchOf(states.at(-1) as SimState, 1)).toBeUndefined();
    });

    it('Stone Gaze freezes a player against the fence, and the fence keeps counting', () => {
      // The Horse petrified while its fence stands: the fence is not affected.
      const start = fencedMatch('snake');
      start.players[1].skillCooldownFrames = 0;
      const framesLeft = showFenceOn(start, 1)?.framesLeft ?? 0;
      const { state, events } = run(start, 30, opponentSkillFirst);
      expect(events).toContainEqual(
        expect.objectContaining({ type: 'skillFire', skill: 'stoneGaze' }),
      );
      expect(state.players[0].stoneFrames).toBeGreaterThan(0);
      expect(showFenceOn(state, 1)?.framesLeft).toBe(framesLeft - 30);
      // It still goes on time.
      const { state: later } = run(state, framesLeft - 30, idle);
      expect(showFenceOn(later, 1)).toBeUndefined();
    });

    it('Stone Gaze during the wind-up cancels the fence; the charge is spent', () => {
      const start = horseMatch('snake');
      start.players[1].skillCooldownFrames = 0;
      const { states, events } = run(start, spec.windupFrames + 40, (i) => [
        i === 0 ? inputOf(Button.Skill) : NO_INPUT,
        i === 5 ? inputOf(Button.Skill) : NO_INPUT,
      ]);
      expect(events.some((e) => e.type === 'skillFire' && e.side === 0)).toBe(false);
      for (const s of states) expect(showFenceOn(s, 1)).toBeUndefined();
      // Nothing holds the cooldown any more: it ticks.
      const last = states.at(-1) as SimState;
      expect(last.players[0].skillCooldownFrames).toBeLessThan(COOLDOWN_FRAMES);
    });

    it('a petrified Snake beside the fence stays put and clear of it', () => {
      const start = fencedMatch('snake');
      const box = boxOf(start);
      const snake = start.players[1];
      snake.x = box.x + reachOf(box, snake);
      snake.stoneFrames = 30;
      const { states } = run(start, 60, opponentHolds(Button.Left));
      for (const s of states.slice(0, 28)) expect(s.players[1].x).toBe(snake.x);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
    });

    it('a Plow sliding the fence into a standing Ox moves the Ox clear', () => {
      const start = fencedMatch('ox');
      start.players[1].skillCooldownFrames = 0;
      const box = boxOf(start);
      // Just right of the fence: the net and fence slide right, toward the Ox.
      start.players[1].x = box.x + reachOf(box, start.players[1]) + 1;
      const { states, events } = run(start, 120, opponentSkillFirst);
      expect(events).toContainEqual(expect.objectContaining({ type: 'skillFire', skill: 'plow' }));
      expect(states.some((s) => s.net.x > NET_CENTER_X + 50)).toBe(true);
      // The net (and the fence with it) moves after the players each frame, so a player it
      // slides into is pushed clear one frame later, like a player beside the net itself:
      // never deeper than the fence moved that frame, and never left inside once it stops.
      states.forEach((s, i) => {
        const ox = s.players[1];
        const box = boxOf(s);
        const prevNetX = (i === 0 ? start : (states[i - 1] as SimState)).net.x;
        const fenceSlide = Math.abs(s.net.x - prevNetX) / 2;
        const depth = reachOf(box, ox) - Math.abs(ox.x - box.x);
        expect(depth, `frame ${i}`).toBeLessThanOrEqual(fenceSlide + 1e-9);
        if (fenceSlide === 0) expect(isInsideFence(s, ox), `frame ${i}`).toBe(false);
        expect(ox.x).toBeGreaterThan(box.x);
      });
      expect(
        isInsideFence(states.at(-1) as SimState, states.at(-1)?.players[1] as PlayerState),
      ).toBe(false);
    });

    it('an Ox’s Plow and the fence both fit in the shrunken court, and the Ox can still clear it', () => {
      const start = fencedMatch('ox');
      start.players[1].skillCooldownFrames = 0;
      start.players[1].x = 780;
      const plowed = run(start, 90, opponentSkillFirst).state;
      const box = boxOf(plowed);
      const ox = plowed.players[1];
      // No room for a full run-up: jump at the wall and start running a few frames into the
      // jump. Some timing must get the Ox over.
      ox.x = feetRangeX(plowed, ox).max;
      expect(runUpStartX(ox, box)).toBeGreaterThan(ox.x);
      const cleared = [];
      for (let delay = 0; delay < 20; delay++) {
        const jumpThenRun = opponent(
          (i) =>
            (i === 0 ? inputOf(Button.Up) : NO_INPUT) |
            (i >= delay ? inputOf(Button.Left) : NO_INPUT),
        );
        const { states, events } = run(plowed, 60, jumpThenRun);
        for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
        if (bonks(events).length === 0 && (states.at(-1)?.players[1].x ?? 0) < box.x) {
          cleared.push(delay);
        }
      }
      expect(cleared).not.toEqual([]);
    });

    it('a Goat’s Mountain lifts a Goat standing beside the fence, and the fence with it', () => {
      const start = fencedMatch('goat');
      start.players[1].skillCooldownFrames = 0;
      const box = boxOf(start);
      start.players[1].x = box.x + reachOf(box, start.players[1]);
      const { states, events } = run(start, 120, (i) => [
        NO_INPUT,
        i === 0 ? inputOf(Button.Skill) : inputOf(Button.Left),
      ]);
      expect(events).toContainEqual(
        expect.objectContaining({ type: 'skillFire', skill: 'mountain' }),
      );
      const raised = states.at(-1) as SimState;
      expect(floorYOf(raised, 1)).toBeLessThan(GROUND_Y);
      expect(raised.players[1].y).toBe(floorYOf(raised, 1));
      expect(boxOf(raised).topY).toBe(floorYOf(raised, 1) - spec.fenceHeightPx);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
    });

    it('a Goat clears the fence on top of its Mountain', () => {
      const start = fencedMatch('goat');
      start.players[1].skillCooldownFrames = 0;
      start.players[1].x = 780;
      const raised = run(start, 60, opponentSkillFirst).state;
      expect(floorYOf(raised, 1)).toBeLessThan(GROUND_Y);
      const box = boxOf(raised);
      const goat = raised.players[1];
      goat.x = runUpStartX(goat, box) ?? 0;
      const { states, events } = run(raised, 60, jumpLeft);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
      expect(bonks(events)).toEqual([]);
      expect(states.at(-1)?.players[1].x).toBeLessThan(box.x);
    });

    it('the Mountain sinking under a standing fence takes it and the Goat down', () => {
      const start = horseMatch('goat');
      start.players[1].skillCooldownFrames = 0;
      // The Goat raises its Mountain first; the fence lands on top, then the Mountain sinks.
      const raised = run(start, 200, opponentSkillFirst).state;
      expect(floorYOf(raised, 1)).toBeLessThan(GROUND_Y);
      const fenced = run(raised, spec.windupFrames + 1, pressSkillFirst).state;
      expect(boxOf(fenced).floorY).toBeLessThan(GROUND_Y);
      const box = boxOf(fenced);
      fenced.players[1].x = box.x + reachOf(box, fenced.players[1]);
      const { states } = run(fenced, 150, opponentHolds(Button.Left));
      const sunk = states.at(-1) as SimState;
      expect(floorYOf(sunk, 1)).toBe(GROUND_Y);
      expect(boxOf(sunk).topY).toBe(GROUND_Y - spec.fenceHeightPx);
      expect(sunk.players[1].y).toBe(GROUND_Y);
      for (const s of states) expect(isInsideFence(s, s.players[1])).toBe(false);
    });
  });

  describe('determinism', () => {
    const scrambleBoth: Inputs = (i) => [
      i % 37 === 0 ? inputOf(Button.Skill) : inputOf(i % 20 < 10 ? Button.Left : Button.Right),
      inputOf(i % 13 < 6 ? Button.Left : Button.Right, i % 17 === 0 ? Button.Up : Button.Left),
    ];

    it('copies the fence on clone, so the copy and the original are independent', () => {
      const landed = fencedMatch();
      const copy = cloneState(landed);
      const fence = showFenceOn(copy, 1);
      expect(fence).toEqual(showFenceOn(landed, 1));
      expect(fence).not.toBe(showFenceOn(landed, 1));
      if (fence) fence.framesLeft -= 50;
      expect(showFenceOn(landed, 1)?.framesLeft).not.toBe(fence?.framesLeft);
    });

    it('changes the hash: its presence, its time left and its size', () => {
      const landed = fencedMatch();
      const base = hashState(landed);
      const without = cloneState(landed);
      without.effects = without.effects.filter((e) => e.kind !== 'showFence');
      expect(hashState(without)).not.toBe(base);
      for (const change of [
        (f: { framesLeft: number }) => (f.framesLeft -= 1),
        (f: { heightPx: number }) => (f.heightPx += 1),
        (f: { halfWidthPx: number }) => (f.halfWidthPx += 1),
      ]) {
        const copy = cloneState(landed);
        const fence = showFenceOn(copy, 1);
        if (!fence) throw new Error('expected a fence');
        const mutable = fence as unknown as {
          framesLeft: number;
          heightPx: number;
          halfWidthPx: number;
        };
        change(mutable);
        expect(hashState(copy)).not.toBe(base);
      }
      // Which side owns it matters too.
      const flipped = cloneState(landed);
      flipped.effects = flipped.effects.map((e) =>
        e.kind === 'showFence' ? { ...e, owner: 1 } : e,
      );
      expect(hashState(flipped)).not.toBe(base);
    });

    it('replays to the same hash after a rollback, from mid wind-up and from mid fence', () => {
      const start = horseMatch('monkey');
      start.players[1].skillCooldownFrames = 0;
      const timeline = run(start, 400, scrambleBoth, true).states;
      expect(timeline.some((s) => showFenceOn(s, 1) !== undefined)).toBe(true);
      for (const at of [5, spec.windupFrames + 30, 150]) {
        const snapshot = cloneState(timeline[at] as SimState);
        const replay = run(snapshot, 400 - at - 1, (i) => scrambleBoth(i + at + 1), true).states;
        replay.forEach((s, i) => {
          expect(hashState(s), `rolled back to ${at}, frame ${i}`).toBe(
            hashState(timeline[at + 1 + i] as SimState),
          );
        });
      }
    });

    it('rolls back a mispredicted cast: re-simulating with the real inputs drops the fence', () => {
      const start = horseMatch();
      const snapshot = cloneState(start);
      // Predicted: the Horse casts. Real: it didn't.
      const predicted = run(start, 60, pressSkillFirst).state;
      expect(showFenceOn(predicted, 1)).toBeDefined();
      const real = run(snapshot, 60, idle).state;
      expect(showFenceOn(real, 1)).toBeUndefined();
      expect(hashState(real)).not.toBe(hashState(predicted));
      // And the original snapshot was untouched by either run.
      expect(hashState(snapshot)).toBe(hashState(horseMatch()));
    });
  });
});
