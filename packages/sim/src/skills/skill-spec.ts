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
    };

export type SkillId = SkillSpec['id'];

export type SpecOf<K extends SkillId> = Extract<SkillSpec, { id: K }>;
