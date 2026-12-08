import type { ActiveEffect } from '../types.ts';
import { blazingDashEffect, blazingDashSkill, dashArmedEffect } from './blazing-dash.ts';
import { hairCloneSkill, hairCloneTowerEffect } from './hair-clone.ts';
import { decoyArmedEffect, decoyBallEffect, decoySplitSkill } from './decoy-split.ts';
import { moonLeapEffect, moonLeapSkill } from './moon-leap.ts';
import { mountainEffect, mountainSkill } from './mountain.ts';
import { plowEffect, plowSkill } from './plow.ts';
import { perchEffect, roostersPerchSkill } from './roosters-perch.ts';
import type { EffectKind, EffectModule, SkillModule } from './skill-module.ts';
import type { SkillId, SkillSpec } from './skill-spec.ts';
import { stoneGazeSkill } from './stone-gaze.ts';
import { stormWindEffect, stormWindSkill } from './storm-wind.ts';
import {
  clawArmedEffect,
  clawBallEffect,
  clawKnockbackEffect,
  tigerClawSkill,
} from './tiger-claw.ts';

const SKILLS: { readonly [K in SkillId]: SkillModule<K> } = {
  plow: plowSkill,
  stoneGaze: stoneGazeSkill,
  moonLeap: moonLeapSkill,
  stormWind: stormWindSkill,
  blazingDash: blazingDashSkill,
  decoySplit: decoySplitSkill,
  mountain: mountainSkill,
  roostersPerch: roostersPerchSkill,
  tigerClaw: tigerClawSkill,
  hairClone: hairCloneSkill,
};

const EFFECTS: { readonly [K in EffectKind]: EffectModule<K> } = {
  plow: plowEffect,
  stormWind: stormWindEffect,
  moonLeap: moonLeapEffect,
  blazingDash: blazingDashEffect,
  dashArmed: dashArmedEffect,
  decoyArmed: decoyArmedEffect,
  decoyBall: decoyBallEffect,
  mountain: mountainEffect,
  perch: perchEffect,
  clawArmed: clawArmedEffect,
  clawBall: clawBallEffect,
  clawKnockback: clawKnockbackEffect,
  hairCloneTower: hairCloneTowerEffect,
};

// The maps are keyed so each module only ever receives its own spec / effect variant; TypeScript
// can't correlate a union key with its union value, hence the widening casts below.

/** The module implementing `spec`. */
export function skillModuleOf(spec: SkillSpec): SkillModule<SkillId> {
  return SKILLS[spec.id] as unknown as SkillModule<SkillId>;
}

/** The module describing how `effect` acts. */
export function effectModuleOf(effect: ActiveEffect): EffectModule<EffectKind> {
  return EFFECTS[effect.kind] as unknown as EffectModule<EffectKind>;
}
