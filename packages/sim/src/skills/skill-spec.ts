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
      readonly cooldownSec: number;
      readonly windupFrames: number;
      readonly jumpScale: number;
      readonly gravityScale: number;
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
