import { GROUND_Y, NET_TOP_Y } from '../constants.ts';
import { secToFrames } from '../time.ts';
import type { EffectModule, SkillModule } from './skill-module.ts';

/**
 * Goat: a stomp, and the Goat's whole side rises into a flat mountain top, with the net top
 * rising just as high. The opponent's floor stays put, so they must hit higher to get the ball
 * over. Usable with the ball on either side.
 */
export const mountainSkill: SkillModule<'mountain'> = {
  id: 'mountain',
  fire({ state, self }, spec) {
    // The floor stays up for `durationSec` from the start of the rise, then falls.
    const totalFrames = secToFrames(spec.durationSec) + spec.rampFrames;
    state.effects = state.effects.filter((e) => !(e.kind === 'mountain' && e.owner === self.side));
    state.effects.push({
      kind: 'mountain',
      owner: self.side,
      framesLeft: totalFrames,
      totalFrames,
      rampFrames: spec.rampFrames,
      heightPx: (GROUND_Y - NET_TOP_Y) * spec.netHeightShare,
    });
  },
};

export const mountainEffect: EffectModule<'mountain'> = {
  kind: 'mountain',
  // In real time, so it also sinks during the pause after a point; it ends with the rally.
  countdown: 'everyFrame',
  ownerFloorRise: (effect) => {
    const elapsed = effect.totalFrames - effect.framesLeft;
    const ramp = Math.min(elapsed, effect.framesLeft, effect.rampFrames);
    return (effect.heightPx * ramp) / effect.rampFrames;
  },
};
