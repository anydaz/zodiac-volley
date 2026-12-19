/**
 * Skill numbers per animal, as a tagged union on `id`. The roster holds one per animal; the
 * module with the same id in `skills/` implements it. Times in seconds are converted with
 * `secToFrames` when the skill fires.
 */
export type SkillSpec =
  | {
      readonly id: 'plow';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      readonly durationSec: number;
      readonly courtShare: number;
      readonly slideSpeed: number;
    }
  | {
      readonly id: 'stoneGaze';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      readonly durationSec: number;
    }
  | {
      readonly id: 'moonLeap';
      /** Counted from when the buff ends. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the buff lasts, in live play; it carries over to the next rally. */
      readonly durationSec: number;
      /** Jump take-off while the buff lasts, as a multiple of the normal jump. */
      readonly jumpScale: number;
      /** Spikes during the buff: speed multiplier, then extra downward speed (px per frame). */
      readonly spikeSpeedScale: number;
      readonly spikeDropBoost: number;
      /**
       * Slam: more drop the higher above the net the ball is hit, from this height (px above
       * the net top), per px, up to a cap. The buff's higher jump is what reaches it.
       */
      readonly slamFromAboveNetPx: number;
      readonly slamDropPerPx: number;
      readonly slamMaxDrop: number;
    }
  | {
      readonly id: 'stormWind';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      readonly durationSec: number;
      readonly accel: number;
    }
  | {
      readonly id: 'showJump';
      /** Held while the fence stands; counted from when it goes. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the fence stands, in live play. */
      readonly durationSec: number;
      /** Height of the fence's top pole above the opponent's floor, px. */
      readonly fenceHeightPx: number;
      /** Half the fence's width, px. */
      readonly fenceHalfWidthPx: number;
    }
  | {
      readonly id: 'decoySplit';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** Split: one ball gets `1 + spreadVxScale` of the sideways speed, the other `1 - ...`. */
      readonly spreadVxScale: number;
      /** Split: the far ball gets this much lift, the short one this much drop (px per frame). */
      readonly spreadVy: number;
    }
  | {
      readonly id: 'mountain';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the floor stays up (from the start of the rise to the start of the fall). */
      readonly durationSec: number;
      /** Frames the floor takes to rise, and again to fall. */
      readonly rampFrames: number;
      /** How high the Goat's floor and the net rise, as a share of the net height. */
      readonly netHeightShare: number;
    }
  | {
      readonly id: 'roostersPerch';
      /** Counted from when the perch ends. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** Frames of the flap from the floor onto the net post. */
      readonly flapFrames: number;
      /** Height of the flap's arc above the straight line to the post, px. */
      readonly flapArcPx: number;
      /** Time on the post, live play only, from landing on it. */
      readonly durationSec: number;
      /** Frames of the hop down to the Rooster's own side. */
      readonly hopFrames: number;
      /** The hop down lands this far from the net, px. */
      readonly hopDistancePx: number;
      /** Height of the hop's arc, px. */
      readonly hopArcPx: number;
      /** Height of the nest on the net top: the net is this much taller while perched, px. */
      readonly nestHeightPx: number;
    }
  | {
      readonly id: 'terrifyingRoar';
      /** Counted from the cast. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How fast the shockwave rolls along the ground, px per frame. */
      readonly waveSpeedPx: number;
      /** How long a hit opponent stays panicked, in live play. */
      readonly panicSec: number;
      /** A panicked player's run speed, as a share of their normal run. */
      readonly panicRunScale: number;
    }
  | {
      readonly id: 'hairClone';
      /** Held while the tower is up; counted from when it ends. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the tower lasts, in live play, from the cast. */
      readonly durationSec: number;
    }
  | {
      readonly id: 'mudBath';
      /** Held while the mud is down; counted from when it dries. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the mud lasts, in live play, from when it lands. */
      readonly durationSec: number;
      /** A muddy player's run speed, as a share of their normal run. */
      readonly runScale: number;
      /** A muddy player's jump reaches this share of the normal jump height. */
      readonly hopHeightShare: number;
      /** A muddy player's dive covers this share of the normal dive distance. */
      readonly slideScale: number;
    }
  | {
      readonly id: 'fetch';
      /** Held from arming until the spit. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** Longest the Dog carries the ball, in live play, before it spits by itself. */
      readonly carrySec: number;
      /** A carrying Dog's jump reaches this share of its normal jump height. */
      readonly carryJumpHeightShare: number;
      /**
       * The powered shots (spike or drive) fly this many times as fast as a Tiger's spike with
       * the same aim. Aimed, not solved: they may hit the net or the back wall.
       */
      readonly shotTigerScale: number;
      /**
       * The solved spits: the auto-spit (with the held direction), and on hit the lob (none)
       * and the dink (held away). `spitForward` is only the auto-spit's.
       */
      readonly spitForward: SpitAim;
      readonly spitNone: SpitAim;
      readonly spitBack: SpitAim;
    };

/** Where a Dog's spit goes. */
export type SpitAim = {
  /** Where it lands, as a share of the opponent's court from the net (0) to the wall (1). */
  readonly landShare: number;
  /** How far above the net tape (and a fence) the ball passes, at least, px. */
  readonly clearancePx: number;
};

export type SkillId = SkillSpec['id'];

export type SpecOf<K extends SkillId> = Extract<SkillSpec, { id: K }>;
