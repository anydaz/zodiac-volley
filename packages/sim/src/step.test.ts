import { describe, expect, it } from 'vitest';

import { physicsOf } from './characters/stats.ts';
import { cloneState } from './clone.ts';
import { GROUND_Y, NET_CENTER_X, NET_HALF_WIDTH, NET_TOP_Y } from './constants.ts';
import { hashState } from './hash.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from './input.ts';
import { createMatch } from './match.ts';
import { step } from './step.ts';
import { liveMatch } from './test-support.ts';
import type { SimState } from './types.ts';

const { Left, Right, Up, Down, Hit, Skill } = Button;

/** Steps `frames` times holding the same buttons. */
function hold(
  s: SimState,
  frames: number,
  left: InputFrame = NO_INPUT,
  right: InputFrame = NO_INPUT,
): SimState {
  let state = s;
  for (let i = 0; i < frames; i++) state = step(state, [left, right]).state;
  return state;
}

/** Parks the ball high above the left court, out of everyone's way. */
function parkBall(s: SimState): void {
  s.ball = { x: 60, y: -2000, vx: 0, vy: 0, isPowered: false };
}

describe('step', () => {
  it('never modifies the state it is given', () => {
    const s = liveMatch('ox', 'snake');
    const before = JSON.stringify(s);
    step(s, [inputOf(Right, Up, Hit), inputOf(Left, Skill)]);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('gives the same result for the same state and inputs', () => {
    const a = hold(liveMatch('dragon', 'rabbit', 5), 200, inputOf(Right), inputOf(Left, Up));
    const b = hold(liveMatch('dragon', 'rabbit', 5), 200, inputOf(Right), inputOf(Left, Up));
    expect(hashState(a)).toBe(hashState(b));
  });

  it('counts frames', () => {
    expect(hold(liveMatch('ox', 'snake'), 7).frame).toBe(7);
  });
});

describe('serve', () => {
  it('holds the ball still for 55 frames, then the rally goes live', () => {
    const s0 = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 });
    const s54 = hold(s0, 54);
    expect(s54.phase).toEqual({ kind: 'serve', framesLeft: 1 });
    expect(s54.ball).toEqual(s0.ball);
    expect(hold(s54, 1).phase).toEqual({ kind: 'play' });
  });
});

describe('running', () => {
  it('moves at the animal’s run speed', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    expect(hold(s, 1, inputOf(Right)).players[0].x).toBe(110 + physicsOf('snake').runSpeed);
  });

  it('stays out of the net and off the walls', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    const margin = physicsOf('snake').radius * 0.8;
    expect(hold(s, 100, inputOf(Right)).players[0].x).toBe(NET_CENTER_X - NET_HALF_WIDTH - margin);
    expect(hold(s, 100, inputOf(Left)).players[0].x).toBe(margin);
  });
});

describe('jumping', () => {
  it('takes off at jump velocity and lands back on the sand', () => {
    const s = liveMatch('rabbit', 'ox');
    parkBall(s);
    const up = hold(s, 1, inputOf(Up));
    expect(up.players[0].isAirborne).toBe(true);
    expect(up.players[0].vy).toBeCloseTo(physicsOf('rabbit').jumpVelocity + 0.75, 12);
    const landed = hold(up, 60);
    expect(landed.players[0]).toMatchObject({ y: GROUND_Y, vy: 0, isAirborne: false });
  });

  it('jumps again on landing while up stays held', () => {
    const s = liveMatch('rabbit', 'ox');
    parkBall(s);
    const airborneFrames = Array.from({ length: 120 }).reduce<[SimState, number]>(
      ([st, n]) => {
        const next = step(st, [inputOf(Up), NO_INPUT]).state;
        return [next, n + (next.players[0].isAirborne ? 1 : 0)];
      },
      [s, 0],
    )[1];
    expect(airborneFrames).toBeGreaterThan(110);
  });
});

describe('diving', () => {
  it('dives on hit + direction on the ground, for 24 frames, only in live play', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    const diving = hold(s, 1, inputOf(Right, Hit));
    expect(diving.players[0].dive).toEqual({ framesLeft: 24, dir: 1 });
    const done = hold(diving, 24, inputOf(Right, Hit));
    expect(done.players[0].dive).toBeNull();
    expect(done.players[0].x).toBeGreaterThan(diving.players[0].x);

    const serving = createMatch({ seed: 1, characters: ['snake', 'ox'], winScore: 15 });
    expect(hold(serving, 1, inputOf(Right, Hit)).players[0].dive).toBeNull();
  });

  it('needs a fresh press of hit for each dive', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    s.players[0].prevInput = inputOf(Hit);
    expect(hold(s, 1, inputOf(Right, Hit)).players[0].dive).toBeNull();
  });
});

describe('touching the ball', () => {
  /** Ball falling straight onto the left player's head. */
  function ballOnHead(s: SimState): void {
    const p = s.players[0];
    s.ball = {
      x: p.x + 10,
      y: p.y - 2 * physicsOf(p.character).radius - 25,
      vx: 0,
      vy: 2,
      isPowered: false,
    };
  }

  it('bumps the ball up and away', () => {
    const s = liveMatch('dragon', 'ox');
    ballOnHead(s);
    const after = hold(s, 3);
    expect(after.ball.vy).toBeLessThan(0);
    expect(after.ball.isPowered).toBe(false);
    expect(after.players[0].hitCooldownFrames).toBeGreaterThan(0);
  });

  it('spikes when hit was pressed in the air', () => {
    const s = liveMatch('dragon', 'ox');
    s.players[0].isAirborne = true;
    s.players[0].y = 300;
    s.players[0].vy = -1;
    ballOnHead(s);
    const after = hold(s, 1, inputOf(Hit, Right, Down));
    // Down + toward the net: fast and steep, scaled by power.
    const power = physicsOf('dragon').power;
    expect(after.players[0].spikeFrames).toBe(13);
    const touched = hold(after, 3, inputOf(Hit, Right, Down));
    expect(touched.ball.isPowered).toBe(true);
    expect(touched.ball.vx).toBeCloseTo(17 * power, 1);
  });

  it('only deflects off a petrified player', () => {
    const s = liveMatch('ox', 'snake');
    s.players[0].stoneFrames = 30;
    ballOnHead(s);
    let after = s;
    while (after.players[0].hitCooldownFrames === 0) after = hold(after, 1, inputOf(Up, Hit));
    expect(after.players[0].isAirborne).toBe(false);
    expect(after.ball.vy).toBe(-8);
    expect(after.ball.isPowered).toBe(false);
  });
});

describe('ball', () => {
  it('bounces off the side walls, losing speed', () => {
    const s = liveMatch('ox', 'snake');
    s.ball = { x: 25, y: 100, vx: -10, vy: 0, isPowered: true };
    const after = hold(s, 1);
    expect(after.ball.x).toBe(20);
    expect(after.ball.vx).toBe(9);
    expect(after.ball.isPowered).toBe(false);
  });

  it('bounces up off the top of the net', () => {
    const s = liveMatch('ox', 'snake');
    s.ball = { x: NET_CENTER_X - 3, y: NET_TOP_Y - 24, vx: 0, vy: 5, isPowered: false };
    const after = hold(s, 1);
    expect(after.ball.y).toBe(NET_TOP_Y - 20);
    expect(after.ball.vy).toBeLessThan(0);
    expect(after.ball.vx).toBe(-1.2);
  });

  it('bounces back off the side of the net', () => {
    const s = liveMatch('ox', 'snake');
    s.ball = { x: NET_CENTER_X - 30, y: 400, vx: 8, vy: -0.42, isPowered: false };
    const after = hold(s, 1);
    expect(after.ball.x).toBe(NET_CENTER_X - 25);
    expect(after.ball.vx).toBeCloseTo(-4.8, 12);
  });
});

describe('scoring', () => {
  it('scores for the other side when the ball lands, then serves from the scorer', () => {
    const s = liveMatch('ox', 'snake');
    s.ball = { x: 250, y: GROUND_Y - 21, vx: 0, vy: 3, isPowered: false };
    const scored = hold(s, 1);
    expect(scored.score).toEqual([0, 1]);
    expect(scored.phase).toEqual({ kind: 'point', framesLeft: 95, scorer: 1 });
    const next = hold(scored, 95);
    expect(next.phase).toEqual({ kind: 'serve', framesLeft: 55 });
    expect(next.servingSide).toBe(1);
    expect(next.ball.x).toBe(next.players[1].x);
  });

  it('ends the match at the win score and makes the winner celebrate', () => {
    const s = liveMatch('ox', 'snake');
    s.score = [14, 3];
    s.ball = { x: 600, y: GROUND_Y - 21, vx: 0, vy: 3, isPowered: false };
    const over = hold(s, 96);
    expect(over.score).toEqual([15, 3]);
    expect(over.phase).toEqual({ kind: 'over', winner: 0 });
    const celebrating = hold(over, 2, inputOf(Left), inputOf(Up));
    expect(celebrating.players[0].isAirborne).toBe(true);
    expect(celebrating.players[1].isAirborne).toBe(false);
  });
});

describe('skills in a match', () => {
  it('fire on a skill press, then cool down only during live play', () => {
    const s = liveMatch('dragon', 'ox');
    parkBall(s);
    s.players[0].skillCooldownFrames = 0;
    const cast = hold(s, 1, inputOf(Skill));
    expect(cast.effects.map((e) => e.kind)).toEqual(['stormWind']);
    expect(cast.players[0].skillCooldownFrames).toBe(22 * 60 - 1);
    const serving = cloneState(cast);
    serving.phase = { kind: 'serve', framesLeft: 50 };
    expect(hold(serving, 10).players[0].skillCooldownFrames).toBe(22 * 60 - 1);
  });

  it('do not cool down while winding up (Plow), and the net then slides toward the Ox', () => {
    const s = liveMatch('ox', 'snake');
    parkBall(s);
    s.players[0].skillCooldownFrames = 0;
    const windup = hold(s, 1, inputOf(Skill));
    expect(windup.players[0].castFrames).toBe(18);
    const fired = hold(windup, 18);
    // Fires as the wind-up ends; the cooldown starts ticking that same frame.
    expect(fired.players[0].skillCooldownFrames).toBe(30 * 60 - 1);
    expect(fired.net.x).toBeLessThan(NET_CENTER_X);
    expect(hold(fired, 40).net.x).toBe(200);
  });

  it('let the net push a ball resting against it', () => {
    const s = liveMatch('ox', 'snake');
    s.effects.push({ kind: 'plow', owner: 0, framesLeft: 100, targetX: 200, slideSpeed: 8.5 });
    s.ball = { x: NET_CENTER_X - 20, y: 400, vx: 0, vy: -0.42, isPowered: false };
    expect(hold(s, 1).ball.x).toBe(NET_CENTER_X - 8.5 - 26);
  });

  it('freeze a petrified player’s input', () => {
    const s = liveMatch('ox', 'snake');
    parkBall(s);
    s.players[1].skillCooldownFrames = 0;
    const gazed = hold(s, 1, NO_INPUT, inputOf(Skill));
    // Player 0 already moved this frame, so the full 36 frames are still ahead.
    expect(gazed.players[0].stoneFrames).toBe(36);
    expect(hold(gazed, 10, inputOf(Up, Right)).players[0].x).toBe(110);
  });

  it('make the Rabbit jump higher, at normal gravity, while Moon Leap lasts', () => {
    const s = liveMatch('rabbit', 'ox');
    parkBall(s);
    s.players[0].skillCooldownFrames = 0;
    const buffed = hold(s, 1, inputOf(Skill));
    const plain = liveMatch('rabbit', 'ox');
    parkBall(plain);
    const jumpVelocity = physicsOf('rabbit').jumpVelocity;
    expect(hold(buffed, 1, inputOf(Up)).players[0].vy).toBeCloseTo(jumpVelocity * 1.2 + 0.75, 12);
    expect(hold(plain, 1, inputOf(Up)).players[0].vy).toBeCloseTo(jumpVelocity + 0.75, 12);
  });

  it('hold the Rabbit’s cooldown until Moon Leap ends', () => {
    const s = liveMatch('rabbit', 'ox');
    parkBall(s);
    s.players[0].skillCooldownFrames = 0;
    let state = hold(s, 1, inputOf(Skill));
    expect(state.players[0].skillCooldownFrames).toBe(18 * 60);
    // Keep the rally live: the parked ball would land and end it.
    const live = (frames: number): void => {
      for (let i = 0; i < frames; i++) {
        parkBall(state);
        state = hold(state, 1);
      }
    };
    // 8 s = 480 frames, counting the one it was cast on.
    live(478);
    expect(state.effects).toHaveLength(1);
    live(1);
    expect(state.effects).toEqual([]);
    expect(state.players[0].skillCooldownFrames).toBe(18 * 60);
    live(10);
    expect(state.players[0].skillCooldownFrames).toBe(18 * 60 - 10);
  });

  it('push the ball with Storm Wind, capped at 14 px per frame', () => {
    const s = liveMatch('dragon', 'ox');
    s.effects.push({ kind: 'stormWind', owner: 0, framesLeft: 100, dir: 1, accel: 0.13 });
    s.ball = { x: 200, y: 50, vx: 13.95, vy: -5, isPowered: false };
    expect(hold(s, 1).ball.vx).toBe(14);
    s.ball.vx = 2;
    expect(hold(s, 1).ball.vx).toBeCloseTo(2.13, 12);
  });
});
