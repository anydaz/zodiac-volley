import type { SkillSpec } from '../skills/skill-spec.ts';

/** Every playable animal, in roster order. Add an animal here first. */
export const CHARACTER_IDS = ['ox', 'snake', 'rabbit', 'dragon'] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

/** Stats are 1–5 each, on a budget of 9 points (idea.md). */
export type CharacterStats = {
  readonly speed: number;
  readonly power: number;
  readonly size: number;
};

export type CharacterDef = {
  readonly id: CharacterId;
  readonly stats: CharacterStats;
  readonly skill: SkillSpec;
};

/**
 * Gameplay data per animal, from the prototype. Names, descriptions and colours are
 * presentation and live in the client. Balance the game by editing these numbers.
 */
export const CHARACTERS: { readonly [K in CharacterId]: CharacterDef & { readonly id: K } } = {
  ox: {
    id: 'ox',
    stats: { speed: 1, power: 3, size: 5 },
    skill: {
      id: 'plow',
      cooldownSec: 30,
      windupFrames: 18,
      durationSec: 4,
      // The Ox keeps this share of the whole court; the opponent gets the rest.
      courtShare: 0.25,
      slideSpeed: 8.5,
    },
  },
  snake: {
    id: 'snake',
    stats: { speed: 4, power: 2, size: 3 },
    skill: { id: 'stoneGaze', cooldownSec: 25, windupFrames: 0, durationSec: 0.6 },
  },
  rabbit: {
    id: 'rabbit',
    stats: { speed: 4, power: 3, size: 2 },
    skill: {
      id: 'moonLeap',
      cooldownSec: 15,
      windupFrames: 0,
      // Higher jumpScale / lower gravityScale = a higher, floatier leap.
      jumpScale: 1.2,
      gravityScale: 0.8,
    },
  },
  dragon: {
    id: 'dragon',
    stats: { speed: 3, power: 3, size: 3 },
    skill: { id: 'stormWind', cooldownSec: 22, windupFrames: 0, durationSec: 3, accel: 0.13 },
  },
};

/** True if `id` names a playable animal (for validating configs from outside). */
export function isCharacterId(id: string): id is CharacterId {
  return (CHARACTER_IDS as readonly string[]).includes(id);
}
