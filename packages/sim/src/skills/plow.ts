import { WORLD_WIDTH } from '../constants.ts';
import { secToFrames } from '../time.ts';
import type { EffectModule, SkillModule } from './skill-module.ts';

/** Ox: stomp, and the net slides toward the Ox so their court shrinks to `courtShare`. */
export const plowSkill: SkillModule<'plow'> = {
  id: 'plow',
  fire({ state, self }, spec) {
    const targetX =
      self.side === 0 ? WORLD_WIDTH * spec.courtShare : WORLD_WIDTH * (1 - spec.courtShare);
    // One field at a time: a new Plow replaces any running one (either player's).
    state.effects = state.effects.filter((e) => e.kind !== 'plow');
    state.effects.push({
      kind: 'plow',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      targetX,
      slideSpeed: spec.slideSpeed,
    });
  },
};

export const plowEffect: EffectModule<'plow'> = {
  kind: 'plow',
  countdown: 'everyFrame',
  netPull: (effect) => ({ targetX: effect.targetX, speed: effect.slideSpeed }),
};
