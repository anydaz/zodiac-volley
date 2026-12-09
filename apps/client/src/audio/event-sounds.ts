import type { SimEvent } from '@zodiac/sim';

import { assertNever } from '../lib/assert-never';
import type { SoundId } from './sounds';

const NONE: readonly SoundId[] = [];

/** The sounds a sim event makes (prototype `sfx` calls). */
export function soundsForEvent(event: SimEvent): readonly SoundId[] {
  switch (event.type) {
    case 'bump':
      return ['hit'];
    case 'spike':
      return ['spike'];
    case 'jump':
      return ['jump'];
    case 'mudHop':
      return ['squelch'];
    case 'dive':
      return ['dive'];
    case 'bounce':
    case 'deflect':
      return ['wall'];
    case 'point':
      return ['point'];
    case 'matchOver':
      return ['win'];
    case 'skillCast':
      // Instant skills make their sound when they fire, on the same frame. The Horse neighs,
      // the Tiger roars, the Pig oinks as it rears up.
      if (event.windupFrames === 0) return NONE;
      if (event.skill === 'showJump') return ['neigh'];
      if (event.skill === 'mudBath') return ['oink'];
      return event.skill === 'terrifyingRoar' ? ['roar'] : ['cast'];
    case 'skillFire':
      switch (event.skill) {
        case 'plow':
          return ['stomp'];
        case 'stoneGaze':
          return ['beam', 'stone'];
        case 'moonLeap':
          return ['moon'];
        case 'stormWind':
          return ['wind'];
        case 'showJump':
          return ['thud'];
        case 'decoySplit':
          return ['trick'];
        case 'mountain':
          return ['quake'];
        case 'roostersPerch':
          return ['flap'];
        case 'terrifyingRoar':
          return ['rumble'];
        case 'hairClone':
          return ['poof'];
        case 'mudBath':
          return ['sploosh'];
        case 'fetch':
          return ['yip'];
        default:
          return assertNever(event.skill);
      }
    case 'decoySplit':
      return ['split'];
    case 'decoyPop':
      return ['pop'];
    case 'fetchCatch':
      return ['chomp'];
    case 'fetchSpit':
      return ['ptoo'];
    case 'roarPanic':
      return ['yelp'];
    case 'hairCloneVanish':
    case 'fenceVanish':
      return ['poof'];
    case 'fenceBonk':
      return ['bonk'];
    case 'rallyStart':
    case 'roundStart':
      return NONE;
    default:
      return assertNever(event);
  }
}
