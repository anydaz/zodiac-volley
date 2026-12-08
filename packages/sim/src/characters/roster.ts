import type { SkillSpec } from '../skills/skill-spec.ts';

/** Every playable animal, in roster order. Add an animal here first. */
export const CHARACTER_IDS = [
  'ox',
  'snake',
  'rabbit',
  'dragon',
  'horse',
  'rat',
  'goat',
  'rooster',
  'tiger',
  'monkey',
] as const;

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
      cooldownSec: 18,
      windupFrames: 0,
      durationSec: 8,
      // Higher jumps, at normal gravity: ~240 px instead of ~166 for the Rabbit.
      jumpScale: 1.2,
      // Higher = heavier spikes: faster, and steeper with more drop.
      spikeSpeedScale: 1.25,
      spikeDropBoost: 4,
      // Slam: buffed spikes are hit ~70 px above the net (median), up to ~130.
      slamFromAboveNetPx: 0,
      slamDropPerPx: 0.06,
      slamMaxDrop: 8,
    },
  },
  dragon: {
    id: 'dragon',
    stats: { speed: 3, power: 3, size: 3 },
    skill: { id: 'stormWind', cooldownSec: 22, windupFrames: 0, durationSec: 3, accel: 0.13 },
  },
  horse: {
    id: 'horse',
    stats: { speed: 5, power: 2, size: 2 },
    skill: {
      id: 'blazingDash',
      // Longer than the first cut (15 s): arming any time and the auto-spike make it reliable.
      cooldownSec: 18,
      // Rear up (the art's skill animation) before the dash. Lower = the dash starts sooner.
      windupFrames: 10,
      // ~3× the Horse's run: half a court in about 15 frames.
      dashSpeed: 24,
      // How far from the net a high ball still counts as a spike point; deeper spikes fall short.
      spikeZonePx: 200,
      // How long after the dash hit still arms a combo spike from the ground.
      comboFrames: 14,
    },
  },
  rat: {
    id: 'rat',
    stats: { speed: 5, power: 3, size: 1 },
    skill: {
      id: 'decoySplit',
      cooldownSec: 20,
      // The sly cast (the art's skill animation) before the trick is armed.
      windupFrames: 18,
      // How far apart the two balls fly: one gets this much more (and the other this much less)
      // of the ball's sideways speed, and this much more lift (px per frame) vs more drop.
      // Higher = easier to tell where each will land, but further apart to cover.
      spreadVxScale: 0.35,
      spreadVy: 2.5,
    },
  },
  goat: {
    id: 'goat',
    stats: { speed: 2, power: 3, size: 4 },
    skill: {
      id: 'mountain',
      cooldownSec: 20,
      // The stomp (the art's skill animation) before the ground rises.
      windupFrames: 18,
      durationSec: 5,
      // ~0.3 s up and ~0.3 s down. Lower = a snappier, harsher lift.
      rampFrames: 18,
      // 30% of the 150 px net = 45 px. Higher = the opponent must hit higher to get the ball over.
      netHeightShare: 0.3,
    },
  },
  rooster: {
    id: 'rooster',
    stats: { speed: 3, power: 4, size: 2 },
    skill: {
      id: 'roostersPerch',
      // Counted from when the perch ends (after the hop down).
      cooldownSec: 22,
      // No wind-up: the flap up is the tell, and the Rooster can't be touched during it.
      windupFrames: 0,
      // ~0.3 s flap from the sand onto the post. Higher = slower, easier to see coming.
      flapFrames: 18,
      // How far the flap arcs above the straight line to the post, px.
      flapArcPx: 24,
      // Time on the post, in live play, from the moment it lands there.
      durationSec: 6,
      // The hop down: frames, how far from the net it lands (px) and its arc (px).
      hopFrames: 20,
      hopDistancePx: 60,
      hopArcPx: 28,
    },
  },
  tiger: {
    id: 'tiger',
    stats: { speed: 2, power: 4, size: 3 },
    skill: {
      id: 'tigerClaw',
      cooldownSec: 18,
      // Arms at once: the claw waits for the Tiger's next spike.
      windupFrames: 0,
      // Higher = a faster, steeper claw spike.
      spikeSpeedScale: 1.5,
      spikeDropBoost: 4,
      // Higher = the receiver lands further back and out of position for longer.
      knockbackPx: 240,
      knockbackFrames: 18,
      // Then stunned where the shove left them (0.5 s); the whole lock is shove + this.
      immobilizeFrames: 30,
    },
  },
  monkey: {
    id: 'monkey',
    stats: { speed: 4, power: 2, size: 3 },
    skill: {
      id: 'hairClone',
      // Counted from when the tower ends.
      cooldownSec: 25,
      // None here: the clones rising into place (TOWER_RISE_FRAMES) is the wind-up, and the
      // Monkey keeps moving through it.
      windupFrames: 0,
      // Higher = the tower stands for longer.
      durationSec: 6,
    },
  },
};

/** True if `id` names a playable animal (for validating configs from outside). */
export function isCharacterId(id: string): id is CharacterId {
  return (CHARACTER_IDS as readonly string[]).includes(id);
}
