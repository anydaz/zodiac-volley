import { hitboxRadius, type Side, type SimEvent, type SimState } from '@zodiac/sim';

import { assertNever } from '../lib/assert-never';
import type { MatchText } from './match-text';
import type { Vfx } from './vfx';

// Screen shake per event, in px (prototype). Bigger = more violent.
const SHAKE_PX = { spike: 10, heavySpike: 14, stomp: 14, petrify: 6, dash: 5, point: 6 } as const;
const SHOUT_COLOR = '#ffe14d';
const PETRIFIED_COLOR = '#d0d0d0';

const hasMoonLeap = (state: SimState, side: Side): boolean =>
  state.effects.some((e) => e.kind === 'moonLeap' && e.owner === side);

/** Where text pops up over a player's head. */
function overHead(state: SimState, side: Side): { x: number; y: number } {
  const p = state.players[side];
  return { x: p.x, y: p.y - hitboxRadius(p.character) * 2 - 50 };
}

/** Particles, popups and shake for one sim event; `state` is the state right after it. */
export function showEventVisuals(
  event: SimEvent,
  state: SimState,
  vfx: Vfx,
  text: MatchText,
): void {
  switch (event.type) {
    case 'spike': {
      // Moon Leap spikes are heavier: a bigger shake and moon dust with the sparks.
      const isHeavy = hasMoonLeap(state, event.side);
      vfx.shake(isHeavy ? SHAKE_PX.heavySpike : SHAKE_PX.spike);
      vfx.sparks(state.ball.x, state.ball.y);
      if (isHeavy) vfx.moonPuff(state.ball.x, state.ball.y);
      break;
    }
    case 'skillCast': {
      const at = overHead(state, event.side);
      vfx.popup(at.x, at.y, text.skillShout(state.players[event.side].character), SHOUT_COLOR);
      break;
    }
    case 'skillFire':
      if (event.skill === 'plow') {
        vfx.shake(SHAKE_PX.stomp);
        vfx.dust(state.players[event.side].x);
      } else if (event.skill === 'stoneGaze') {
        const target: Side = event.side === 0 ? 1 : 0;
        const at = overHead(state, target);
        vfx.beam(event.side);
        vfx.popup(at.x, at.y, text.petrified, PETRIFIED_COLOR);
        vfx.shake(SHAKE_PX.petrify);
      } else if (event.skill === 'blazingDash') {
        // Kicks off from where it stands.
        const p = state.players[event.side];
        if (!p.isAirborne) vfx.dust(p.x);
        vfx.shake(SHAKE_PX.dash);
      }
      break;
    case 'decoySplit':
      // Both balls fly out of one puff, so neither looks like the original.
      vfx.smokePuff(state.ball.x, state.ball.y);
      break;
    case 'decoyPop':
      vfx.pop(event.x, event.y);
      break;
    case 'point':
      vfx.shake(SHAKE_PX.point);
      break;
    case 'roundStart':
      vfx.clear();
      break;
    case 'jump':
    case 'dive':
    case 'bump':
    case 'deflect':
    case 'bounce':
    case 'rallyStart':
    case 'matchOver':
      break;
    default:
      assertNever(event);
  }
}
