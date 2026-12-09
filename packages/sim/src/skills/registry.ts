import type { ActiveEffect } from '../types.ts';
import { hairCloneSkill, hairCloneTowerEffect } from './hair-clone.ts';
import { fetchEffect, fetchSkill } from './fetch.ts';
import { decoyArmedEffect, decoyBallEffect, decoySplitSkill } from './decoy-split.ts';
import { moonLeapEffect, moonLeapSkill } from './moon-leap.ts';
import { mudBathEffect, mudBathSkill } from './mud-bath.ts';
import { mountainEffect, mountainSkill } from './mountain.ts';
import { plowEffect, plowSkill } from './plow.ts';
import { perchEffect, roostersPerchSkill } from './roosters-perch.ts';
import { showFenceEffect, showJumpSkill } from './show-jump.ts';
import type { EffectKind, EffectModule, SkillModule } from './skill-module.ts';
import type { SkillId, SkillSpec } from './skill-spec.ts';
import { stoneGazeSkill } from './stone-gaze.ts';
import { stormWindEffect, stormWindSkill } from './storm-wind.ts';
import { roarPanicEffect, roarWaveEffect, terrifyingRoarSkill } from './terrifying-roar.ts';

const SKILLS: { readonly [K in SkillId]: SkillModule<K> } = {
  plow: plowSkill,
  stoneGaze: stoneGazeSkill,
  moonLeap: moonLeapSkill,
  stormWind: stormWindSkill,
  showJump: showJumpSkill,
  decoySplit: decoySplitSkill,
  mountain: mountainSkill,
  roostersPerch: roostersPerchSkill,
  terrifyingRoar: terrifyingRoarSkill,
  hairClone: hairCloneSkill,
  mudBath: mudBathSkill,
  fetch: fetchSkill,
};

const EFFECTS: { readonly [K in EffectKind]: EffectModule<K> } = {
  plow: plowEffect,
  stormWind: stormWindEffect,
  moonLeap: moonLeapEffect,
  showFence: showFenceEffect,
  decoyArmed: decoyArmedEffect,
  decoyBall: decoyBallEffect,
  mountain: mountainEffect,
  perch: perchEffect,
  roarWave: roarWaveEffect,
  roarPanic: roarPanicEffect,
  hairCloneTower: hairCloneTowerEffect,
  mudBath: mudBathEffect,
  fetch: fetchEffect,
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
