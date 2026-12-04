import { secToFrames } from '../time.ts';
import type { EffectModule, SkillModule } from './skill-module.ts';

/** Dragon: a gale that pushes the ball toward the opponent's side. */
export const stormWindSkill: SkillModule<'stormWind'> = {
  id: 'stormWind',
  fire({ state, self }, spec) {
    // One wind at a time: a new gale replaces any running one.
    state.effects = state.effects.filter((e) => e.kind !== 'stormWind');
    state.effects.push({
      kind: 'stormWind',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      dir: self.side === 0 ? 1 : -1,
      accel: spec.accel,
    });
  },
};

export const stormWindEffect: EffectModule<'stormWind'> = {
  kind: 'stormWind',
  countdown: 'livePlay',
  ballAccelX: (effect) => effect.dir * effect.accel,
};
