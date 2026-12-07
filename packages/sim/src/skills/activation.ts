import { CHARACTERS } from '../characters/roster.ts';
import { ignoreEvents, type Emit } from '../events.ts';
import { secToFrames } from '../time.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import { skillModuleOf } from './registry.ts';
import type { SkillCtx } from './skill-module.ts';
import type { SkillSpec } from './skill-spec.ts';

/** The skill of the animal a player is using. */
export function skillOf(player: PlayerState): SkillSpec {
  return CHARACTERS[player.character].skill;
}

/** Full cooldown in frames. */
export function cooldownFramesOf(spec: SkillSpec): number {
  return secToFrames(spec.cooldownSec);
}

/** Every match starts with the skill half charged (idea.md → Skill system). */
export function initialCooldownFramesOf(spec: SkillSpec): number {
  return Math.floor(cooldownFramesOf(spec) / 2);
}

const ctxFor = (state: SimState, side: Side): SkillCtx => ({
  state,
  self: state.players[side],
  opponent: state.players[side === 0 ? 1 : 0],
});

/**
 * True if the skill's own condition (like "ball on my side") allows it right now. The HUD
 * shows a charged skill grey while this is false.
 */
export function skillConditionMet(state: SimState, side: Side): boolean {
  const ctx = ctxFor(state, side);
  const spec = skillOf(ctx.self);
  const module = skillModuleOf(spec);
  return module.canActivate?.(ctx, spec) ?? true;
}

/**
 * Starts `side`'s skill if it can be used now: live rally, cooled down, not petrified, not
 * already winding up, and the skill's own condition. It winds up, or arms if the skill waits
 * for its moment (the cooldown starts either way). Returns whether it started.
 */
export function tryActivateSkill(state: SimState, side: Side, emit: Emit = ignoreEvents): boolean {
  const ctx = ctxFor(state, side);
  const { self } = ctx;
  if (state.phase.kind !== 'play') return false;
  if (self.skillCooldownFrames > 0 || self.stoneFrames > 0 || self.castFrames > 0) return false;
  if (!skillConditionMet(state, side)) return false;
  const spec = skillOf(self);
  self.skillCooldownFrames = cooldownFramesOf(spec);
  emit({ type: 'skillCast', side, skill: spec.id, windupFrames: spec.windupFrames });
  if (!skillModuleOf(spec).arm?.(ctx, spec)) startWindup(state, side, emit);
  return true;
}

/** Starts `side`'s wind-up, or fires the skill at once if it has none. */
export function startWindup(state: SimState, side: Side, emit: Emit = ignoreEvents): void {
  const self = state.players[side];
  const spec = skillOf(self);
  if (spec.windupFrames > 0) self.castFrames = spec.windupFrames;
  else fireSkill(state, side, emit);
}

/** Fires `side`'s skill now (at the end of its wind-up). */
export function fireSkill(state: SimState, side: Side, emit: Emit = ignoreEvents): void {
  const ctx = ctxFor(state, side);
  const spec = skillOf(ctx.self);
  skillModuleOf(spec).fire(ctx, spec);
  emit({ type: 'skillFire', side, skill: spec.id });
}
