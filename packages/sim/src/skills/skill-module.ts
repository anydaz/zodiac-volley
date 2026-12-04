import type { ActiveEffect, PlayerState, SimState } from '../types.ts';
import type { SkillId, SpecOf } from './skill-spec.ts';

export type SkillCtx = {
  readonly state: SimState;
  readonly self: PlayerState;
  readonly opponent: PlayerState;
};

/** One animal's skill. Adding an animal adds a module; `step` never changes. */
export type SkillModule<K extends SkillId> = {
  readonly id: K;
  /** Extra conditions beyond cooldown, stone and wind-up (e.g. Moon Leap needs the ground). */
  canActivate?(ctx: SkillCtx, spec: SpecOf<K>): boolean;
  /** Runs when the wind-up ends (or at once if there is none). */
  fire(ctx: SkillCtx, spec: SpecOf<K>): void;
};

export type EffectKind = ActiveEffect['kind'];
export type EffectOf<K extends EffectKind> = Extract<ActiveEffect, { kind: K }>;

/** Where a skill holds the net this frame. */
export type NetPull = { readonly targetX: number; readonly speed: number };

/**
 * How a lasting effect acts on the world. Hooks are read by the systems at fixed points in
 * `step`, so effect order never depends on which skill was written first.
 */
export type EffectModule<K extends EffectKind> = {
  readonly kind: K;
  /**
   * When `framesLeft` counts down: `everyFrame` in every phase (read first, then counted, so
   * the last frame still applies), `livePlay` only during a rally (counted first), or `never`.
   */
  readonly countdown: 'everyFrame' | 'livePlay' | 'never';
  /** Removed when its owner touches the ground. */
  readonly endsWhenOwnerLands?: boolean;
  netPull?(effect: EffectOf<K>): NetPull;
  /** Added to the ball's vx each live frame before it moves. */
  ballAccelX?(effect: EffectOf<K>): number;
  /** Multiplies the owner's gravity. */
  ownerGravityScale?(effect: EffectOf<K>): number;
};
