import { describe, expect, it } from 'vitest';

import { cloneState } from './clone.ts';
import { hashState } from './hash.ts';
import { createMatch } from './match.ts';
import { changed, leavesOf } from './state-leaves.test-support.ts';
import type { MatchPhase, SimState } from './types.ts';

/** A state with every optional part filled in, so every field is reachable. */
function busyState(phase: MatchPhase = { kind: 'point', framesLeft: 40, scorer: 1 }): SimState {
  const s = createMatch({ seed: 99, characters: ['rabbit', 'dragon'], winScore: 15 });
  s.frame = 4321;
  s.phase = phase;
  s.players[0].dive = { framesLeft: 9, dir: -1 };
  s.players[1].isAirborne = true;
  s.ball = { x: 321.5, y: 87.25, vx: -6.5, vy: 3.75, isPowered: true };
  s.net.x = 377;
  s.effects = [
    { kind: 'plow', owner: 0, framesLeft: 100, targetX: 200, slideSpeed: 8.5 },
    { kind: 'stormWind', owner: 1, framesLeft: 50, dir: -1, accel: 0.13 },
    {
      kind: 'moonLeap',
      owner: 0,
      framesLeft: 40,
      jumpScale: 1.2,
      spikeSpeedScale: 1.25,
      spikeDropBoost: 4,
      slamFromAboveNetPx: 0,
      slamDropPerPx: 0.06,
      slamMaxDrop: 8,
    },
    {
      kind: 'blazingDash',
      owner: 1,
      framesLeft: 20,
      comboFrames: 14,
      vx: -18.5,
      vy: -6.25,
      isHitBuffered: true,
    },
    { kind: 'dashArmed', owner: 1, isHitBuffered: true },
    { kind: 'decoyArmed', owner: 0, spreadVxScale: 0.35, spreadVy: 2.5 },
    { kind: 'mountain', owner: 0, framesLeft: 200, totalFrames: 318, rampFrames: 18, heightPx: 45 },
    { kind: 'perch', owner: 0, framesLeft: 7, stage: 'flap', fromX: 140.5, fromY: 440 },
    { kind: 'perch', owner: 1, framesLeft: 300, stage: 'perched' },
    { kind: 'perch', owner: 0, framesLeft: 12, stage: 'hop', fromX: 400, fromY: 250.5, toX: 340 },
    {
      kind: 'clawArmed',
      owner: 1,
      spikeSpeedScale: 1.5,
      spikeDropBoost: 4,
      knockbackPx: 240,
      knockbackFrames: 18,
      immobilizeFrames: 30,
    },
    { kind: 'clawBall', owner: 0, knockbackPx: 240, knockbackFrames: 18, immobilizeFrames: 30 },
    { kind: 'clawKnockback', owner: 0, framesLeft: 37, vx: 13.5, immobilizeFrames: 30 },
    {
      kind: 'hairCloneTower',
      owner: 0,
      framesLeft: 90,
      riseFramesLeft: 4,
      clones: [
        {
          side: 0,
          character: 'monkey',
          x: 250.5,
          y: 360,
          vy: 0,
          isAirborne: false,
          spikeFrames: 0,
          dive: null,
          hitCooldownFrames: 2,
          skillCooldownFrames: 0,
          castFrames: 0,
          stoneFrames: 4,
          prevInput: 0,
        },
        {
          side: 0,
          character: 'monkey',
          x: 250.5,
          y: 270.25,
          vy: -4.5,
          isAirborne: true,
          spikeFrames: 3,
          dive: { framesLeft: 5, dir: 1 },
          hitCooldownFrames: 2,
          skillCooldownFrames: 0,
          castFrames: 0,
          stoneFrames: 4,
          prevInput: 0,
        },
      ],
    },
    { kind: 'decoyBall', owner: 1, x: 210.5, y: 99.25, vx: -3.5, vy: 1.75, isPowered: true },
  ];
  s.score = [3, 11];
  s.servingSide = 1;
  return s;
}

const PHASES: MatchPhase[] = [
  { kind: 'serve', framesLeft: 12 },
  { kind: 'play' },
  { kind: 'point', framesLeft: 40, scorer: 1 },
  { kind: 'over', winner: 0 },
];

describe('cloneState', () => {
  it('makes an equal copy', () => {
    const s = busyState();
    expect(cloneState(s)).toEqual(s);
  });

  it.each(PHASES)('shares nothing mutable with the original ($kind phase)', (phase) => {
    const original = busyState(phase);
    const before = JSON.stringify(original);
    const copy = cloneState(original);
    for (const leaf of leavesOf(copy)) {
      if (leaf.path.startsWith('$.config.')) continue; // shared on purpose: never mutated
      leaf.set(changed(leaf.get()));
    }
    expect(JSON.stringify(original)).toBe(before);
  });
});

describe('hashState', () => {
  it('is equal for equal states and stable for a known state', () => {
    expect(hashState(busyState())).toBe(hashState(cloneState(busyState())));
    expect(hashState(createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 15 }))).toBe(
      HASH_OF_FRESH_OX_SNAKE_MATCH,
    );
  });

  it.each(PHASES)('changes when any single field changes ($kind phase)', (phase) => {
    const base = busyState(phase);
    const baseHash = hashState(base);
    const missed: string[] = [];
    for (const leaf of leavesOf(base)) {
      if (leaf.path.endsWith('.kind')) continue; // union tags: covered by the next test
      // Own config per copy: cloneState shares it, and the base must stay untouched.
      const copy: SimState = {
        ...cloneState(base),
        config: JSON.parse(JSON.stringify(base.config)),
      };
      const target = leavesOf(copy).find((l) => l.path === leaf.path);
      target?.set(changed(target.get()));
      if (hashState(copy) === baseHash) missed.push(leaf.path);
    }
    expect(missed).toEqual([]);
  });

  it('tells phases and effect kinds apart', () => {
    const phaseHashes = PHASES.map((phase) => hashState(busyState(phase)));
    expect(new Set(phaseHashes).size).toBe(PHASES.length);
    const plowOnly = busyState();
    plowOnly.effects = [{ kind: 'plow', owner: 0, framesLeft: 50, targetX: -1, slideSpeed: 0.13 }];
    const windOnly = busyState();
    windOnly.effects = [{ kind: 'stormWind', owner: 0, framesLeft: 50, dir: -1, accel: 0.13 }];
    expect(hashState(plowOnly)).not.toBe(hashState(windOnly));
  });

  it('treats -0 and 0 as the same state', () => {
    const a = busyState();
    const b = busyState();
    a.ball.vx = 0;
    b.ball.vx = -0;
    expect(hashState(a)).toBe(hashState(b));
  });

  it('tells effect order apart', () => {
    const a = busyState();
    const b = busyState();
    b.effects.reverse();
    expect(hashState(a)).not.toBe(hashState(b));
  });
});

// Pins the hash function itself: changing it changes every golden replay.
const HASH_OF_FRESH_OX_SNAKE_MATCH = 1491819103;
