import { NET_TOP_Y } from '../constants.ts';
import { clamp } from '../math.ts';
import { secToFrames } from '../time.ts';
import type { EffectModule, SkillModule } from './skill-module.ts';

/**
 * Rabbit: a timed buff, usable on the ground or in the air. While it lasts the Rabbit jumps
 * higher and spikes heavier: faster, and the higher above the net, the steeper. It counts down
 * only in live play and carries over to the next rally. The cooldown waits for it to end.
 */
export const moonLeapSkill: SkillModule<'moonLeap'> = {
  id: 'moonLeap',
  fire({ state, self }, spec) {
    state.effects = state.effects.filter((e) => !(e.kind === 'moonLeap' && e.owner === self.side));
    state.effects.push({
      kind: 'moonLeap',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      jumpScale: spec.jumpScale,
      spikeSpeedScale: spec.spikeSpeedScale,
      spikeDropBoost: spec.spikeDropBoost,
      slamFromAboveNetPx: spec.slamFromAboveNetPx,
      slamDropPerPx: spec.slamDropPerPx,
      slamMaxDrop: spec.slamMaxDrop,
    });
  },
};

export const moonLeapEffect: EffectModule<'moonLeap'> = {
  kind: 'moonLeap',
  countdown: 'livePlay',
  holdsOwnerCooldown: true,
  keepsBetweenRallies: true,
  ownerJumpScale: (effect) => effect.jumpScale,
  spikeBoost: (effect, ballY) => {
    const aboveSlamLine = NET_TOP_Y - effect.slamFromAboveNetPx - ballY;
    const slam = clamp(aboveSlamLine * effect.slamDropPerPx, 0, effect.slamMaxDrop);
    return { speedScale: effect.spikeSpeedScale, dropBoost: effect.spikeDropBoost + slam };
  },
};
