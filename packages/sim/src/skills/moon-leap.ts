import { physicsOf } from '../characters/stats.ts';
import type { EffectModule, SkillModule } from './skill-module.ts';

/** Rabbit: a higher, floatier jump for a steep spike. Only from the ground. */
export const moonLeapSkill: SkillModule<'moonLeap'> = {
  id: 'moonLeap',
  canActivate: ({ self }) => !self.isAirborne,
  fire({ state, self }, spec) {
    self.vy = physicsOf(self.character).jumpVelocity * spec.jumpScale;
    self.isAirborne = true;
    state.effects = state.effects.filter((e) => !(e.kind === 'moonLeap' && e.owner === self.side));
    state.effects.push({ kind: 'moonLeap', owner: self.side, gravityScale: spec.gravityScale });
  },
};

export const moonLeapEffect: EffectModule<'moonLeap'> = {
  kind: 'moonLeap',
  countdown: 'never',
  endsWhenOwnerLands: true,
  ownerGravityScale: (effect) => effect.gravityScale,
};
