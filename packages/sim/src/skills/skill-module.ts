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
  /** Extra conditions beyond cooldown, stone and wind-up. */
  canActivate?(ctx: SkillCtx, spec: SpecOf<K>): boolean;
  /**
   * Runs on activation, before any wind-up. Returns true if the skill is now armed and its
   * wind-up waits: the module starts it later with `startWindup`.
   */
  arm?(ctx: SkillCtx, spec: SpecOf<K>): boolean;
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
  /** The owner's skill cooldown doesn't tick while this effect lasts. */
  readonly holdsOwnerCooldown?: boolean;
  /** Survives the end of a rally (other effects end when the court resets). */
  readonly keepsBetweenRallies?: boolean;
  netPull?(effect: EffectOf<K>): NetPull;
  /** Added to the ball's vx each live frame before it moves. */
  ballAccelX?(effect: EffectOf<K>): number;
  /** Multiplies the owner's jump take-off. */
  ownerJumpScale?(effect: EffectOf<K>): number;
  /** Makes the owner's spikes heavier, hit with the ball at `ballY`. */
  spikeBoost?(effect: EffectOf<K>, ballY: number): SpikeBoost;
  /** Moves the owner this frame instead of their own legs and gravity; `null` = not now. */
  ownerMotion?(effect: EffectOf<K>): OwnerMotion | null;
  /** Raises the owner's floor (and the net top with it) by this many px. */
  ownerFloorRise?(effect: EffectOf<K>): number;
  /** While it lasts, hit arms the owner's spike from the ground too (a combo). */
  readonly letsOwnerSpikeFromGround?: boolean;
  /** True while every touch by the owner is a spike, without a hit press. */
  ownerTouchSpikes?(effect: EffectOf<K>): boolean;
  /** True while the ball passes through the owner: their touches don't count. */
  ignoresOwnerTouches?(effect: EffectOf<K>): boolean;
  /** The owner's skill is armed and waiting to go off (shown on the HUD). */
  isArmed?(effect: EffectOf<K>, owner: PlayerState): boolean;
};

/** A forced move of a player's feet, px per frame. */
export type OwnerMotion = { readonly vx: number; readonly vy: number };

export type SpikeBoost = { readonly speedScale: number; readonly dropBoost: number };
