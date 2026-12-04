import { describe, expect, it } from 'vitest';

import { createMatch, startRound } from './match.ts';
import { fireSkill } from './skills/activation.ts';

describe('createMatch', () => {
  it('starts in the serve phase with both players home and the ball over the server', () => {
    const state = createMatch({ seed: 7, characters: ['ox', 'dragon'], winScore: 15 });
    expect(state.phase).toEqual({ kind: 'serve', framesLeft: 55 });
    expect(state.players.map((p) => [p.x, p.y])).toEqual([
      [110, 440],
      [690, 440],
    ]);
    expect(state.ball).toEqual({ x: 110, y: 150, vx: 0, vy: 0, isPowered: false });
    expect(state.net.x).toBe(400);
    expect(state.rng).toBe(7);
  });

  it('rejects unknown characters, bad win scores and bad seeds', () => {
    const ok = { seed: 1, characters: ['ox', 'snake'], winScore: 15 } as const;
    // @ts-expect-error: an id from outside the roster, as an untyped caller could send.
    expect(() => createMatch({ ...ok, characters: ['ox', 'cat'] })).toThrow(RangeError);
    expect(() => createMatch({ ...ok, winScore: 0 })).toThrow(RangeError);
    expect(() => createMatch({ ...ok, seed: -1 })).toThrow(RangeError);
  });
});

describe('startRound', () => {
  it('resets the court but keeps skill cooldowns and held buttons', () => {
    const state = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 });
    state.players[1].x = 500;
    state.players[1].skillCooldownFrames = 12;
    state.players[1].prevInput = 3;
    state.net.x = 250;
    state.effects.push({ kind: 'stormWind', owner: 0, framesLeft: 50, dir: 1, accel: 0.13 });
    state.servingSide = 1;
    startRound(state);
    expect(state.players[1]).toMatchObject({ x: 690, skillCooldownFrames: 12, prevInput: 3 });
    expect(state.net.x).toBe(400);
    expect(state.effects).toEqual([]);
    expect(state.ball.x).toBe(690);
  });

  it('keeps Moon Leap: the buff outlasts the point', () => {
    const state = createMatch({ seed: 1, characters: ['rabbit', 'dragon'], winScore: 15 });
    state.effects.push({ kind: 'stormWind', owner: 1, framesLeft: 50, dir: -1, accel: 0.13 });
    state.players[0].skillCooldownFrames = 0;
    state.phase = { kind: 'play' };
    fireSkill(state, 0);
    const buff = state.effects[1];
    startRound(state);
    expect(state.effects).toEqual([buff]);
  });
});
