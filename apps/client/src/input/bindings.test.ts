import { describe, expect, it } from 'vitest';

import {
  boundCodes,
  DEFAULT_BINDINGS,
  parseBindings,
  rebindKey,
  soloKeys,
  type Bindings,
} from './bindings';

describe('DEFAULT_BINDINGS', () => {
  it('keeps the prototype controls', () => {
    const [p1, p2] = DEFAULT_BINDINGS.players;
    expect(p1.keys).toEqual({
      left: ['KeyA'],
      right: ['KeyD'],
      up: ['KeyW'],
      down: ['KeyS'],
      hit: ['KeyZ', 'Space'],
      skill: ['KeyX'],
    });
    expect(p2.keys.hit).toEqual(['Enter', 'NumpadEnter']);
    expect(p2.keys.skill).toEqual(['ShiftRight', 'Slash']);
  });

  it('never binds one key to two actions', () => {
    const all = DEFAULT_BINDINGS.players.flatMap((p) => Object.values(p.keys).flat());
    expect(new Set(all).size).toBe(all.length);
  });

  it('survives a round trip through storage', () => {
    expect(parseBindings(JSON.parse(JSON.stringify(DEFAULT_BINDINGS)))).toEqual(DEFAULT_BINDINGS);
  });
});

describe('soloKeys', () => {
  it('lets the solo player use both players’ keys', () => {
    const keys = soloKeys(DEFAULT_BINDINGS);
    expect(keys.left).toEqual(['KeyA', 'ArrowLeft']);
    expect(keys.hit).toEqual(['KeyZ', 'Space', 'Enter', 'NumpadEnter']);
  });
});

describe('boundCodes', () => {
  it('lists every key the game uses', () => {
    const codes = boundCodes(DEFAULT_BINDINGS);
    expect(codes.has('Space')).toBe(true);
    expect(codes.has('ArrowUp')).toBe(true);
    expect(codes.has('KeyQ')).toBe(false);
  });
});

describe('rebindKey', () => {
  it('replaces the action’s keys', () => {
    const next = rebindKey(DEFAULT_BINDINGS, 0, 'up', 'KeyK');
    expect(next.players[0].keys.up).toEqual(['KeyK']);
    expect(next.players[1]).toEqual(DEFAULT_BINDINGS.players[1]);
  });

  it('takes the key off any other action, on either player', () => {
    const next = rebindKey(DEFAULT_BINDINGS, 0, 'hit', 'ArrowUp');
    expect(next.players[0].keys.hit).toEqual(['ArrowUp']);
    expect(next.players[1].keys.up).toEqual([]);
  });

  it('does not change the original', () => {
    const before = JSON.stringify(DEFAULT_BINDINGS);
    rebindKey(DEFAULT_BINDINGS, 1, 'skill', 'KeyL');
    expect(JSON.stringify(DEFAULT_BINDINGS)).toBe(before);
  });
});

describe('parseBindings', () => {
  it.each([
    ['null', null],
    ['a string', 'wasd'],
    ['one player', { players: [DEFAULT_BINDINGS.players[0]] }],
    [
      'a missing action',
      {
        players: [
          { ...DEFAULT_BINDINGS.players[0], keys: { left: ['KeyA'] } },
          DEFAULT_BINDINGS.players[1],
        ],
      },
    ],
    [
      'a bad gamepad control',
      {
        players: [
          {
            ...DEFAULT_BINDINGS.players[0],
            gamepad: { ...DEFAULT_BINDINGS.players[0].gamepad, hit: [{ kind: 'axis', index: 0 }] },
          },
          DEFAULT_BINDINGS.players[1],
        ],
      },
    ],
  ])('rejects %s', (_, value) => {
    expect(parseBindings(value)).toBeNull();
  });

  it('accepts empty key lists (an action can be unbound)', () => {
    const unbound: Bindings = rebindKey(DEFAULT_BINDINGS, 0, 'hit', 'ArrowUp');
    expect(parseBindings(unbound)).toEqual(unbound);
  });
});
