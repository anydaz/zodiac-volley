import type { SkillSpec } from '../skills/skill-spec.ts';

/** Every playable animal, in Chinese zodiac order (the select screen shows them this way). */
export const CHARACTER_IDS = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'goat',
  'monkey',
  'rooster',
  'dog',
  'pig',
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
    skill: {
      id: 'stoneGaze',
      cooldownSec: 25,
      windupFrames: 0,
      // How long the opponent stays stone. Higher = more time to score past a statue.
      durationSec: 1,
    },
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
    skill: {
      id: 'stormWind',
      cooldownSec: 22,
      windupFrames: 0,
      // Live play only.
      durationSec: 4,
      // Push on the ball, px per frame². Higher = a stronger wind.
      accel: 0.16,
    },
  },
  horse: {
    id: 'horse',
    stats: { speed: 5, power: 2, size: 2 },
    skill: {
      id: 'showJump',
      // Held while the fence stands.
      cooldownSec: 20,
      // The neigh and stamp (the art's skill animation) before the fence drops (~0.3 s).
      windupFrames: 18,
      durationSec: 5,
      // ~2/3 of a normal jump (~144 px for a size-3 animal); even the Ox (~118 px) clears it.
      // Higher = only well-timed jumps get over.
      fenceHeightPx: 96,
      // Higher = a longer jump is needed to get across.
      fenceHalfWidthPx: 16,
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
      // The nest on the net top the Rooster stands on; it raises the net while perched, px.
      nestHeightPx: 20,
    },
  },
  tiger: {
    id: 'tiger',
    stats: { speed: 2, power: 4, size: 3 },
    skill: {
      id: 'terrifyingRoar',
      cooldownSec: 18,
      // The roar before the wave (~0.25 s): the tell an opponent can jump on.
      windupFrames: 15,
      // Crosses the 800 px court in about 0.6 s. Higher = harder to time a jump over it.
      waveSpeedPx: 22,
      // Higher = the opponent plays with swapped controls for longer.
      panicSec: 2,
      // Little scared steps. Lower = slower while panicked.
      panicRunScale: 0.6,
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
  pig: {
    id: 'pig',
    stats: { speed: 2, power: 2, size: 5 },
    skill: {
      id: 'mudBath',
      // Held while the mud is down; counted from when it dries.
      cooldownSec: 25,
      // The belly-flop (the art's skill animation) before the mud lands (~0.3 s).
      windupFrames: 18,
      // How long the opponent's half stays muddy, in live play, from when it lands.
      durationSec: 4,
      // Lower = slower through the mud.
      runScale: 0.75,
      // The squelch hop reaches this share of the normal jump height. Too low to spike or block.
      hopHeightShare: 0.15,
      // A dive is a belly-slide this share of the normal dive's distance.
      slideScale: 0.5,
    },
  },
  dog: {
    id: 'dog',
    stats: { speed: 3, power: 2, size: 4 },
    skill: {
      id: 'fetch',
      // Held from arming until the spit.
      cooldownSec: 20,
      // None: pressing it arms the catch at once.
      windupFrames: 0,
      // Higher = more time to trot to a better spot before it spits by itself.
      carrySec: 1.5,
      // Higher = a carrying Dog jumps higher, to spike down from above the net.
      carryJumpHeightShare: 1.5,
      // Powered shots (spike, drive) are this many times as fast as a Tiger's spike.
      shotTigerScale: 1.5,
      // Auto-spit held toward the net: a solved drive deep into the back court.
      spitForward: { landShare: 0.85, clearancePx: 12 },
      // No direction: a high lob to mid-court.
      spitNone: { landShare: 0.5, clearancePx: 110 },
      // Held away: a short dink just over the tape.
      spitBack: { landShare: 0.12, clearancePx: 10 },
    },
  },
};

/** True if `id` names a playable animal (for validating configs from outside). */
export function isCharacterId(id: string): id is CharacterId {
  return (CHARACTER_IDS as readonly string[]).includes(id);
}
