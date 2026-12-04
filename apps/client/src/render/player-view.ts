import {
  constants,
  FRAMES_PER_SECOND,
  hitboxRadius,
  horizontalOf,
  type PlayerState,
  type Side,
  type SimState,
} from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import type { AnimalArt } from './animal-art';
import { createAnimalView } from './animal-view';
import { createLabel, setLabel } from './label';
import type { MatchText } from './match-text';
import { createShadow, placeShadow } from './shadow';

const { GROUND_Y } = constants;

export type PlayerView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

const facingOf = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/** Running = steering on the ground under your own control (drives the bob). */
function isRunning(p: PlayerState, state: SimState): boolean {
  return (
    !p.isAirborne &&
    p.dive === null &&
    p.stoneFrames === 0 &&
    p.castFrames === 0 &&
    state.phase.kind !== 'over' &&
    horizontalOf(p.prevInput) !== 0
  );
}

const hasMoonLeap = (state: SimState, side: Side): boolean =>
  state.effects.some((e) => e.kind === 'moonLeap' && e.owner === side);

/** One player: shadow, skill glows, the animal and the petrify countdown. */
export function createPlayerView(
  art: AnimalArt,
  layer: Container,
  player: PlayerState,
  text: MatchText,
): PlayerView {
  const { side, character } = player;
  const radius = hitboxRadius(character);
  const root = new Container();
  const shadow = createShadow();
  const glow = new Graphics().circle(0, 0, 1).fill('#ffffff');
  const animal = createAnimalView(art, character);
  const stoneTimer = createLabel(14, '#dddddd');
  root.addChild(shadow, glow, animal.root, stoneTimer);
  layer.addChild(root);

  return {
    draw: (state, tick) => {
      const p = state.players[side];
      placeShadow(shadow, p.x, GROUND_Y - p.y, radius * 0.85);

      // Wind-up glow pulses; Moon Leap's glow is steady.
      glow.position.set(p.x, p.y - radius);
      if (p.castFrames > 0) {
        glow.visible = true;
        glow.tint = '#ffe65a';
        glow.alpha = 0.35 + Math.sin(tick * 0.6) * 0.2;
        glow.scale.set(radius * 1.4);
      } else if (hasMoonLeap(state, side)) {
        glow.visible = true;
        glow.tint = '#fffad2';
        glow.alpha = 0.3;
        glow.scale.set(radius * 1.3);
      } else {
        glow.visible = false;
      }

      animal.root.position.set(p.x, p.y);
      animal.update({
        facing: facingOf(side),
        radius,
        isAirborne: p.isAirborne,
        isRunning: isRunning(p, state),
        isDiving: p.dive !== null,
        isSpiking: p.spikeFrames > 0,
        isStone: p.stoneFrames > 0,
        isCasting: p.castFrames > 0,
        animFrame: state.frame,
        tick,
      });

      stoneTimer.visible = p.stoneFrames > 0;
      if (stoneTimer.visible) {
        setLabel(stoneTimer, text.seconds((p.stoneFrames / FRAMES_PER_SECOND).toFixed(1)));
        stoneTimer.position.set(p.x, p.y - radius * 2 - 40);
      }
    },
    // Children include the animal; its shared drawings stay with `art`.
    destroy: () => root.destroy({ children: true }),
  };
}
