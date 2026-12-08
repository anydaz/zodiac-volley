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
      readonly id: 'blazingDash';
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** Top dash speed, px per frame. The dash may go faster to reach a ball about to land. */
      readonly dashSpeed: number;
      /** The dash aims for the ball at spike height (at or above the net top) this close to the net, px. */
      readonly spikeZonePx: number;
      /** After the dash, frames in which hit still arms a spike from the ground. */
      readonly comboFrames: number;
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
    }
  | {
      readonly id: 'tigerClaw';
      /** Held while armed; counted from the claw spike (or the end of the rally). */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** The claw spike: speed multiplier, then extra downward speed (px per frame). */
      readonly spikeSpeedScale: number;
      readonly spikeDropBoost: number;
      /** How far the first receiver of a claw ball is shoved toward their baseline, px. */
      readonly knockbackPx: number;
      /** Frames the shove takes; the receiver can't act during them. */
      readonly knockbackFrames: number;
      /** Frames after the shove that the receiver stays stunned: no run, jump, dive or hit. */
      readonly immobilizeFrames: number;
    }
  | {
      readonly id: 'hairClone';
      /** Held while the tower is up; counted from when it ends. */
      readonly cooldownSec: number;
      readonly windupFrames: number;
      /** How long the tower lasts, in live play, from the cast. */
      readonly durationSec: number;
    };

export type SkillId = SkillSpec['id'];

export type SpecOf<K extends SkillId> = Extract<SkillSpec, { id: K }>;
