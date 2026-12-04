import { secToFrames } from '../time.ts';
import type { SkillModule } from './skill-module.ts';

/** Snake: one glare and the opponent is petrified at once, cancelling spike, dive and wind-up. */
export const stoneGazeSkill: SkillModule<'stoneGaze'> = {
  id: 'stoneGaze',
  fire({ opponent }, spec) {
    opponent.stoneFrames = secToFrames(spec.durationSec);
    opponent.spikeFrames = 0;
    opponent.dive = null;
    opponent.castFrames = 0;
  },
};
