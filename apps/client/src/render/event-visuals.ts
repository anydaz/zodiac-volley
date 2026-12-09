import {
  constants,
  fenceBoxOn,
  floorYOf,
  hitboxRadius,
  hairCloneTowerOf,
  type Side,
  type SimEvent,
  type SimState,
} from '@zodiac/sim';

import { assertNever } from '../lib/assert-never';
import type { MatchText } from './match-text';
import type { Vfx } from './vfx';

// Screen shake per event, in px (prototype). Bigger = more violent.
const SHAKE_PX = {
  spike: 10,
  heavySpike: 14,
  stomp: 14,
  quake: 12,
  petrify: 6,
  fenceDrop: 10,
  fenceBonk: 3,
  roar: 16,
  panic: 4,
  sploosh: 12,
  chomp: 3,
  point: 6,
} as const;
/** Mountain: dust bursts spread across the Goat's side as the ground heaves up. */
const QUAKE_DUST_COUNT = 4;
/** Where the Horse's fence goes up in smoke, above its base, px. */
const FENCE_PUFF_ABOVE_FLOOR_PX = 48;
const SHOUT_COLOR = '#ffe14d';
const PETRIFIED_COLOR = '#d0d0d0';
const PANIC_COLOR = '#8fd3ff';
const PANIC_ABOVE_SHOUT_PX = 28;
const FETCH_COLOR = '#ffffff';
const GOOD_BOY_COLOR = '#ff7fa8';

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
      } else if (event.skill === 'showJump') {
        // The fence thuds down in the opponent's half in a cloud of sand.
        const target: Side = event.side === 0 ? 1 : 0;
        const box = fenceBoxOn(state, target);
        if (box) vfx.dust(box.x, box.floorY);
        vfx.shake(SHAKE_PX.fenceDrop);
      } else if (event.skill === 'hairClone') {
        // Each clone pops up in a puff of smoke where it will stand.
        const monkey = state.players[event.side];
        const radius = hitboxRadius(monkey.character);
        const count = hairCloneTowerOf(state, event.side)?.clones.length ?? 0;
        for (let level = 1; level <= count; level++) {
          vfx.smokePuff(monkey.x, monkey.y - level * 2 * radius - radius);
        }
      } else if (event.skill === 'terrifyingRoar') {
        // The roar bursts out of the Tiger and the whole court shakes; the wave rolls from here.
        const tiger = state.players[event.side];
        const radius = hitboxRadius(tiger.character);
        vfx.roarBurst(tiger.x, tiger.y - radius * 1.4);
        vfx.dust(tiger.x, floorYOf(state, event.side));
        vfx.shake(SHAKE_PX.roar);
      } else if (event.skill === 'mudBath') {
        // SPLOOSH: the Pig flops and the mud flies over the net onto the opponent's sand.
        const pig = state.players[event.side];
        const floorY = floorYOf(state, event.side);
        vfx.mudSplash(pig.x, floorY - 10, event.side === 0 ? 1 : -1);
        vfx.mudSplat(pig.x, floorY);
        vfx.shake(SHAKE_PX.sploosh);
      } else if (event.skill === 'roostersPerch') {
        // Takes off from the floor in a puff of sand (the flap has already lifted it a little).
        vfx.dust(state.players[event.side].x, floorYOf(state, event.side));
      } else if (event.skill === 'mountain') {
        // The whole side heaves up: dust all along it.
        const { NET_CENTER_X, WORLD_WIDTH, GROUND_Y } = constants;
        const from = event.side === 0 ? 0 : NET_CENTER_X;
        const width = WORLD_WIDTH - NET_CENTER_X;
        for (let i = 0; i < QUAKE_DUST_COUNT; i++) {
          vfx.dust(from + (width * (i + 0.5)) / QUAKE_DUST_COUNT, GROUND_Y);
        }
        vfx.shake(SHAKE_PX.quake);
      }
      break;
    case 'roarPanic': {
      const at = overHead(state, event.side);
      // Above where a skill shout would be, so the two never overlap.
      vfx.popup(at.x, at.y - PANIC_ABOVE_SHOUT_PX, text.panicked, PANIC_COLOR);
      vfx.shake(SHAKE_PX.panic);
      break;
    }
    case 'decoySplit':
      // Both balls fly out of one puff, so neither looks like the original.
      vfx.smokePuff(state.ball.x, state.ball.y);
      break;
    case 'decoyPop':
      vfx.pop(event.x, event.y);
      break;
    case 'fetchCatch': {
      // CHOMP: the ball stops dead in the Dog's mouth.
      const at = overHead(state, event.side);
      vfx.popup(at.x, at.y, text.chomp, FETCH_COLOR);
      vfx.shake(SHAKE_PX.chomp);
      break;
    }
    case 'fetchSpit': {
      const at = overHead(state, event.side);
      vfx.popup(at.x, at.y, text.ptoo, FETCH_COLOR);
      vfx.drool(event.x, event.y);
      break;
    }
    case 'fenceBonk':
      // The fence itself wobbles (fence-view); a little knock on top.
      vfx.shake(SHAKE_PX.fenceBonk);
      break;
    case 'fenceVanish':
      vfx.smokePuff(event.x, event.y - FENCE_PUFF_ABOVE_FLOOR_PX);
      break;
    case 'hairCloneVanish':
      vfx.smokePuff(event.x, event.y - hitboxRadius(state.players[event.side].character));
      break;
    case 'point':
      vfx.shake(SHAKE_PX.point);
      break;
    case 'roundStart':
      vfx.clear();
      break;
    case 'mudHop': {
      const p = state.players[event.side];
      vfx.mudSplat(p.x, floorYOf(state, event.side));
      break;
    }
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

/** A Dog's spit scored, untouched: "Good boy!" and a heart over its head. */
export function showGoodBoy(state: SimState, side: Side, vfx: Vfx, text: MatchText): void {
  const at = overHead(state, side);
  vfx.heartPop(at.x, at.y + 30);
  vfx.popup(at.x, at.y, text.goodBoy, GOOD_BOY_COLOR);
}
