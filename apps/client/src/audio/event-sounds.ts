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
      // Instant skills make their sound when they fire, on the same frame. The Horse neighs.
      if (event.windupFrames === 0) return NONE;
      return event.skill === 'showJump' ? ['neigh'] : ['cast'];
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
        case 'tigerClaw':
          return ['growl'];
        case 'hairClone':
          return ['poof'];
        default:
          return assertNever(event.skill);
      }
    case 'decoySplit':
      return ['split'];
    case 'decoyPop':
      return ['pop'];
    case 'clawSpike':
      return ['slash'];
    case 'clawKnockback':
      return ['thump'];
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
