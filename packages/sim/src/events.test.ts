import { describe, expect, it } from 'vitest';

import { GROUND_Y } from './constants.ts';
import type { SimEvent } from './events.ts';
import { Button, inputOf, NO_INPUT, type InputFrame } from './input.ts';
import { createMatch } from './match.ts';
import { step } from './step.ts';
import { liveMatch } from './test-support.ts';
import type { SimState } from './types.ts';

const { Left, Right, Up, Hit, Skill } = Button;

/** Steps holding the same buttons and collects every event. */
function run(
  s: SimState,
  frames: number,
  left: InputFrame = NO_INPUT,
  right: InputFrame = NO_INPUT,
): { state: SimState; events: SimEvent[] } {
  let state = s;
  const events: SimEvent[] = [];
  for (let i = 0; i < frames; i++) {
    const result = step(state, [left, right]);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

const types = (events: readonly SimEvent[]): string[] => events.map((e) => e.type);

function parkBall(s: SimState): void {
  s.ball = { x: 60, y: -2000, vx: 0, vy: 0, isPowered: false };
}

describe('events', () => {
  it('tag each event with the frame it happened on', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    s.frame = 500;
    const { events } = run(s, 1, inputOf(Up));
    expect(events).toEqual([{ type: 'jump', side: 0, frame: 500 }]);
  });

  it('report jumps and dives', () => {
    const s = liveMatch('snake', 'ox');
    parkBall(s);
    expect(types(run(s, 1, inputOf(Right, Hit)).events)).toEqual(['dive']);
  });

  it('report the rally going live after the serve pause', () => {
    const s = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 });
    const { events } = run(s, 55);
    expect(events).toEqual([{ type: 'rallyStart', frame: 54 }]);
  });

  it('report bumps, spikes and deflects by side', () => {
    const bump = liveMatch('dragon', 'ox');
    bump.ball = { x: 120, y: GROUND_Y - 100, vx: 0, vy: 2, isPowered: false };
    expect(run(bump, 3).events).toContainEqual(expect.objectContaining({ type: 'bump', side: 0 }));

    const spike = liveMatch('dragon', 'ox');
    spike.players[0] = { ...spike.players[0], isAirborne: true, y: 300, vy: -1 };
    spike.ball = { x: 120, y: 300 - 100, vx: 0, vy: 2, isPowered: false };
    expect(types(run(spike, 3, inputOf(Hit)).events)).toContain('spike');

    const stone = liveMatch('ox', 'snake');
    stone.players[0].stoneFrames = 30;
    stone.ball = { x: 120, y: GROUND_Y - 120, vx: 0, vy: 2, isPowered: false };
    expect(types(run(stone, 3).events)).toContain('deflect');
  });

  it('report wall and net bounces', () => {
    const wall = liveMatch('ox', 'snake');
    wall.ball = { x: 25, y: 100, vx: -10, vy: 0, isPowered: false };
    expect(run(wall, 1).events).toEqual([{ type: 'bounce', surface: 'wall', frame: 0 }]);

    const net = liveMatch('ox', 'snake');
    net.ball = { x: 370, y: 400, vx: 8, vy: -0.42, isPowered: false };
    expect(types(run(net, 1).events)).toEqual(['bounce']);
  });

  it('report skill cast and fire, with the wind-up in between', () => {
    const s = liveMatch('ox', 'snake');
    parkBall(s);
    s.players[0].skillCooldownFrames = 0;
    const { events } = run(s, 19, inputOf(Skill));
    expect(events).toEqual([
      { type: 'skillCast', side: 0, skill: 'plow', windupFrames: 18, frame: 0 },
      { type: 'skillFire', side: 0, skill: 'plow', frame: 18 },
    ]);
  });

  it('report instant skills as cast and fire in the same frame', () => {
    const s = liveMatch('ox', 'snake');
    parkBall(s);
    s.players[1].skillCooldownFrames = 0;
    expect(types(run(s, 1, NO_INPUT, inputOf(Skill)).events)).toEqual(['skillCast', 'skillFire']);
  });

  it('report points with the new score, then the next round', () => {
    const s = liveMatch('ox', 'snake');
    s.ball = { x: 250, y: GROUND_Y - 21, vx: 0, vy: 3, isPowered: false };
    const { events } = run(s, 96);
    expect(events).toEqual([
      { type: 'point', scorer: 1, score: [0, 1], frame: 0 },
      { type: 'roundStart', servingSide: 1, frame: 95 },
    ]);
  });

  it('report the end of the match, and keep the celebration silent', () => {
    const s = liveMatch('ox', 'snake');
    s.score = [3, 14];
    s.ball = { x: 250, y: GROUND_Y - 21, vx: 0, vy: 3, isPowered: false };
    const { events } = run(s, 160, inputOf(Left));
    expect(types(events)).toEqual(['point', 'matchOver']);
    expect(events[1]).toMatchObject({ winner: 1 });
  });

  it('come out the same when a frame is simulated again (rollback)', () => {
    const s = liveMatch('dragon', 'rabbit', 9);
    const first = step(s, [inputOf(Right, Up, Hit), inputOf(Skill)]);
    const again = step(s, [inputOf(Right, Up, Hit), inputOf(Skill)]);
    expect(again.events).toEqual(first.events);
  });
});
