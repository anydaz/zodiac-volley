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
 * Starts `side`'s skill if it can be used now: live rally, cooled down, not petrified, not
 * already winding up, and the skill's own condition. Returns whether it started.
 */
export function tryActivateSkill(state: SimState, side: Side, emit: Emit = ignoreEvents): boolean {
  const ctx = ctxFor(state, side);
  const { self } = ctx;
  if (state.phase.kind !== 'play') return false;
  if (self.skillCooldownFrames > 0 || self.stoneFrames > 0 || self.castFrames > 0) return false;
  const spec = skillOf(self);
  const module = skillModuleOf(spec);
  if (module.canActivate && !module.canActivate(ctx, spec)) return false;
  self.skillCooldownFrames = cooldownFramesOf(spec);
  emit({ type: 'skillCast', side, skill: spec.id, windupFrames: spec.windupFrames });
  if (spec.windupFrames > 0) self.castFrames = spec.windupFrames;
  else fireSkill(state, side, emit);
  return true;
}

/** Fires `side`'s skill now (at the end of its wind-up). */
export function fireSkill(state: SimState, side: Side, emit: Emit = ignoreEvents): void {
  const ctx = ctxFor(state, side);
  const spec = skillOf(ctx.self);
  skillModuleOf(spec).fire(ctx, spec);
  emit({ type: 'skillFire', side, skill: spec.id });
}
