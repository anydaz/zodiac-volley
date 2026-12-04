import type { CharacterId } from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import { animalVariantAt, TEMPLATE_RADIUS, type AnimalArt } from './animal-art';

/** Everything that decides how an animal is posed this frame. */
export type AnimalPose = {
  /** 1 = facing right. */
  readonly facing: 1 | -1;
  /** Hitbox radius in world px; the drawing is scaled to it. */
  readonly radius: number;
  readonly isAirborne: boolean;
  readonly isRunning: boolean;
  readonly isDiving: boolean;
  readonly isSpiking: boolean;
  readonly isStone: boolean;
  readonly isCasting: boolean;
  /** Drives the run bob. */
  readonly animFrame: number;
  /** Visual tick, for looks that alternate (the snake's tongue). */
  readonly tick: number;
};

export type AnimalView = {
  /** Positioned at the feet by the caller. */
  readonly root: Container;
  update: (pose: AnimalPose) => void;
  destroy: () => void;
};

// Pose tweaks from the prototype (in template px / radians).
const DIVE_LIFT = 4;
const DIVE_TILT = 1.25;
const AIR_STRETCH = { x: 0.94, y: 1.06 } as const;
const CAST_SQUASH = { x: 1.08, y: 0.92 } as const;
const RUN_BOB_HEIGHT = 3;
const RUN_BOB_SPEED = 0.35;

/** One placeholder animal drawn with Pixi Graphics, posed like the prototype. */
export function createAnimalView(art: AnimalArt, id: CharacterId): AnimalView {
  const root = new Container();
  const pose = new Container();
  // Built on a shared context, so the Graphics never owns (or destroys) one.
  const body = new Graphics(art.contextFor(id, { isStone: false, isSpiking: false, variant: 0 }));
  pose.addChild(body);
  root.addChild(pose);

  return {
    root,
    update: (p) => {
      const k = p.radius / TEMPLATE_RADIUS;
      root.scale.set(p.facing * k, k);

      pose.position.set(0, 0);
      pose.rotation = 0;
      pose.scale.set(1, 1);
      if (p.isDiving) {
        pose.position.set(0, -DIVE_LIFT);
        pose.rotation = DIVE_TILT;
      } else if (p.isAirborne) {
        pose.scale.set(AIR_STRETCH.x, AIR_STRETCH.y);
      } else if (p.isRunning) {
        pose.position.y = -Math.abs(Math.sin(p.animFrame * RUN_BOB_SPEED)) * RUN_BOB_HEIGHT;
      } else if (p.isCasting) {
        pose.scale.set(CAST_SQUASH.x, CAST_SQUASH.y);
      }

      const context = art.contextFor(id, {
        isStone: p.isStone,
        isSpiking: p.isSpiking,
        variant: animalVariantAt(id, p.tick),
      });
      if (body.context !== context) body.context = context;
    },
    // The shared contexts belong to `art` and outlive the view.
    destroy: () => root.destroy({ children: true }),
  };
}
