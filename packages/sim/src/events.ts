import type { SkillId } from './skills/skill-spec.ts';
import type { Side } from './types.ts';

/** What happened in a step, for sound, effects and UI. The sim itself never plays anything. */
export type SimEventBody =
  | { readonly type: 'jump'; readonly side: Side }
  | { readonly type: 'dive'; readonly side: Side }
  | { readonly type: 'bump'; readonly side: Side }
  | { readonly type: 'spike'; readonly side: Side }
  /** The ball bounced off a petrified player. */
  | { readonly type: 'deflect'; readonly side: Side }
  | { readonly type: 'bounce'; readonly surface: 'wall' | 'net' }
  /** Skill started: `windupFrames` > 0 means a visible wind-up before `skillFire`. */
  | {
      readonly type: 'skillCast';
      readonly side: Side;
      readonly skill: SkillId;
      readonly windupFrames: number;
    }
  | { readonly type: 'skillFire'; readonly side: Side; readonly skill: SkillId }
  /** "Ready?" is over: the ball is live. */
  | { readonly type: 'rallyStart' }
  | { readonly type: 'point'; readonly scorer: Side; readonly score: readonly [number, number] }
  /** Court reset for the next rally. */
  | { readonly type: 'roundStart'; readonly servingSide: Side }
  | { readonly type: 'matchOver'; readonly winner: Side };

/**
 * An event with the frame it happened on. After a rollback the same frames are simulated
 * again; presentation de-duplicates by `frame` + `type` (+ side) instead of replaying sounds.
 */
export type SimEvent = SimEventBody & { readonly frame: number };

/** Records an event for the frame being simulated. */
export type Emit = (event: SimEventBody) => void;

/** For callers that don't need events (tests, AI look-ahead). */
export const ignoreEvents: Emit = () => undefined;
