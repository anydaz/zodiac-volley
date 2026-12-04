import { describe, expect, it } from 'vitest';

import { CHARACTER_IDS, CHARACTERS, isCharacterId } from './roster.ts';
import { hitboxCentreAboveFeet, hitboxRadius, physicsOf } from './stats.ts';

describe('roster', () => {
  it('keys every animal by its own id', () => {
    for (const id of CHARACTER_IDS) expect(CHARACTERS[id].id).toBe(id);
  });

  it('keeps stats within 1–5 on a 9-point budget', () => {
    for (const id of CHARACTER_IDS) {
      const { speed, power, size } = CHARACTERS[id].stats;
      for (const stat of [speed, power, size]) expect(stat >= 1 && stat <= 5).toBe(true);
      expect(speed + power + size).toBe(9);
    }
  });

  it('recognises only roster ids', () => {
    expect(isCharacterId('ox')).toBe(true);
    expect(isCharacterId('cat')).toBe(false);
  });
});

describe('stats → physics (prototype STAT table)', () => {
  it('matches the prototype numbers', () => {
    expect(physicsOf('ox')).toEqual({
      runSpeed: 4.8,
      power: 1.075,
      radius: 48,
      jumpVelocity: -13.7,
    });
    expect(physicsOf('rabbit').radius).toBe(36);
    expect(physicsOf('snake').runSpeed).toBe(7.2);
    expect(physicsOf('dragon').jumpVelocity).toBeCloseTo(-15.1, 12);
  });

  it('drops the hitbox centre to half a radius while diving', () => {
    expect(hitboxRadius('snake')).toBe(40);
    expect(hitboxCentreAboveFeet('snake', false)).toBe(40);
    expect(hitboxCentreAboveFeet('snake', true)).toBe(20);
  });
});
