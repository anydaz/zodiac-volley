import { describe, expect, expectTypeOf, it } from 'vitest';

import { Button, inputOf, NO_INPUT } from './input.ts';
import type { MatchConfig, SimState } from './types.ts';

/** Plain data only: what survives JSON and structuredClone unchanged. */
type PlainData =
  number | string | boolean | null | readonly PlainData[] | { readonly [key: string]: PlainData };

const config: MatchConfig = { seed: 0x5eed, characters: ['ox', 'snake'], winScore: 15 };

const midRally: SimState = {
  config,
  frame: 1234,
  phase: { kind: 'play' },
  players: [
    {
      side: 0,
      character: 'ox',
      x: 180.5,
      y: 360.25,
      vy: -4.5,
      isAirborne: true,
      spikeFrames: 6,
      dive: null,
      hitCooldownFrames: 0,
      skillCooldownFrames: 0,
      castFrames: 0,
      stoneFrames: 0,
      prevInput: inputOf(Button.Up, Button.Hit),
    },
    {
      side: 1,
      character: 'snake',
      x: 610,
      y: 440,
      vy: 0,
      isAirborne: false,
      spikeFrames: 0,
      dive: { framesLeft: 12, dir: -1 },
      hitCooldownFrames: 3,
      skillCooldownFrames: 900,
      castFrames: 0,
      stoneFrames: 20,
      prevInput: NO_INPUT,
    },
  ],
  ball: { x: 300, y: 120, vx: 7.25, vy: -2, isPowered: true },
  net: { x: 260 },
  effects: [
    { kind: 'plow', owner: 0, framesLeft: 120, targetX: 200, slideSpeed: 8.5 },
    {
      kind: 'moonLeap',
      owner: 1,
      framesLeft: 40,
      jumpScale: 1.2,
      spikeSpeedScale: 1.25,
      spikeDropBoost: 4,
      slamFromAboveNetPx: 0,
      slamDropPerPx: 0.06,
      slamMaxDrop: 8,
    },
  ],
  score: [7, 9],
  servingSide: 1,
  rng: 0xdeadbeef,
};

describe('SimState', () => {
  it('is plain data, so rollback can clone and hash it', () => {
    expectTypeOf<SimState>().toExtend<PlainData>();
    expectTypeOf<MatchConfig>().toExtend<PlainData>();
  });

  it('survives a JSON round trip unchanged', () => {
    expect(JSON.parse(JSON.stringify(midRally))).toEqual(midRally);
  });
});
