import type { SimEvent, SimEventBody } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { soundsForEvent } from './event-sounds';

const at = (body: SimEventBody): SimEvent => ({ ...body, frame: 1 });

describe('soundsForEvent', () => {
  it.each<[string, SimEvent, string[]]>([
    ['bump', at({ type: 'bump', side: 0 }), ['hit']],
    ['spike', at({ type: 'spike', side: 1 }), ['spike']],
    ['wall bounce', at({ type: 'bounce', surface: 'wall' }), ['wall']],
    ['net bounce', at({ type: 'bounce', surface: 'net' }), ['wall']],
    ['statue deflect', at({ type: 'deflect', side: 0 }), ['wall']],
    ['point', at({ type: 'point', scorer: 0, score: [1, 0] }), ['point']],
    ['match over', at({ type: 'matchOver', winner: 1 }), ['win']],
    ['plow stomp', at({ type: 'skillFire', side: 0, skill: 'plow' }), ['stomp']],
    ['stone gaze', at({ type: 'skillFire', side: 0, skill: 'stoneGaze' }), ['beam', 'stone']],
    ['rally start', at({ type: 'rallyStart' }), []],
  ])('%s', (_, event, sounds) => {
    expect(soundsForEvent(event)).toEqual(sounds);
  });

  it('plays the wind-up sound only for skills with a wind-up', () => {
    const cast = (windupFrames: number) =>
      at({ type: 'skillCast', side: 0, skill: 'plow', windupFrames });
    expect(soundsForEvent(cast(18))).toEqual(['cast']);
    expect(soundsForEvent(cast(0))).toEqual([]);
  });
});
