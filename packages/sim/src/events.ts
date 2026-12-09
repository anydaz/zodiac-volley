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
  /** Rat's armed ball crossed the net and split in two, where the ball is now. */
  | { readonly type: 'decoySplit'; readonly side: Side }
  /** The Rat's fake ball popped at (x, y). `side` = the Rat. */
  | { readonly type: 'decoyPop'; readonly side: Side; readonly x: number; readonly y: number }
  /** The Tiger's shockwave panicked a player. `side` = who panics. */
  | { readonly type: 'roarPanic'; readonly side: Side }
  /** One of the Monkey's clones vanished from (x, y): its time ran out or the rally ended. */
  | {
      readonly type: 'hairCloneVanish';
      readonly side: Side;
      readonly x: number;
      readonly y: number;
    }
  /** A muddy player's jump: only a squelchy little hop. */
  | { readonly type: 'mudHop'; readonly side: Side }
  /** The Dog caught the ball in its mouth at (x, y). */
  | { readonly type: 'fetchCatch'; readonly side: Side; readonly x: number; readonly y: number }
  /**
   * The Dog spat the ball from (x, y): `aim` 1 = held toward the net (a drive), 0 = none (a lob),
   * -1 = held away (a dink).
   */
  | {
      readonly type: 'fetchSpit';
      readonly side: Side;
      readonly aim: -1 | 0 | 1;
      readonly x: number;
      readonly y: number;
    }
  /** A player or the ball bumped into the Horse's fence. `side` = the Horse. */
  | { readonly type: 'fenceBonk'; readonly side: Side }
  /** The Horse's fence went, from its base at (x, y): its time ran out or the rally ended. */
  | { readonly type: 'fenceVanish'; readonly side: Side; readonly x: number; readonly y: number }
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
