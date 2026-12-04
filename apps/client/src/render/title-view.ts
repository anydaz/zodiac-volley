import { constants, hitboxRadius, type CharacterId } from '@zodiac/sim';

import { createAnimalView, type AnimalView } from './animal-view';
import type { Scene } from './scene';
import { createShadow, placeShadow } from './shadow';

const { GROUND_Y } = constants;

/** Two animals hopping on the court behind the title menu (prototype `drawMenu`). */
const HOPPERS: readonly {
  id: CharacterId;
  x: number;
  phase: number;
  facing: 1 | -1;
}[] = [
  { id: 'ox', x: 200, phase: 0, facing: 1 },
  { id: 'rabbit', x: 600, phase: 1.6, facing: -1 },
];
const HOP_HEIGHT_PX = 30;
const HOP_SPEED = 0.06;

export type TitleView = {
  draw: () => void;
  destroy: () => void;
};

export function createTitleView(scene: Scene): TitleView {
  const hoppers = HOPPERS.map((h) => {
    const shadow = createShadow();
    const view: AnimalView = createAnimalView(scene.art, h.id);
    scene.layers.players.addChild(shadow, view.root);
    return { ...h, shadow, view, radius: hitboxRadius(h.id) };
  });

  return {
    draw: () => {
      const tick = scene.tick;
      for (const h of hoppers) {
        const y = GROUND_Y - Math.abs(Math.sin(tick * HOP_SPEED + h.phase)) * HOP_HEIGHT_PX;
        placeShadow(h.shadow, h.x, GROUND_Y - y, h.radius * 0.85);
        h.view.root.position.set(h.x, y);
        h.view.update({
          facing: h.facing,
          radius: h.radius,
          isAirborne: y < GROUND_Y - 1,
          isRunning: false,
          isDiving: false,
          isSpiking: false,
          isStone: false,
          isCasting: false,
          animFrame: tick,
          tick,
        });
      }
      scene.court.drawNet(constants.NET_CENTER_X);
    },
    destroy: () => {
      for (const h of hoppers) {
        h.shadow.destroy();
        h.view.destroy();
      }
    },
  };
}
