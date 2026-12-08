import { floorYOf, hitboxRadius, monkeyDoubleOf, type Side, type SimState } from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import { createSpriteBody, createVectorBody, type PlayerBody } from './player-body';
import type { SpriteChoice } from './player-view';
import type { Scene } from './scene';
import { createShadow, placeShadow } from './shadow';

/** The double reads as a copy: see-through, with a pale halo. Lower = more ghostly. */
const DOUBLE_ALPHA = 0.6;
const HALO_COLOR = '#dff4ff';
const HALO_ALPHA = 0.35;

export type DoubleView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

/**
 * A Monkey's double (Hair Clone) for `side`: the Monkey's own art, translucent, over a pale
 * halo. Hidden while the double isn't out. The body is built on first use.
 */
export function createDoubleView(
  scene: Scene,
  layer: Container,
  side: Side,
  spriteFor: SpriteChoice,
): DoubleView {
  const root = new Container();
  root.alpha = DOUBLE_ALPHA;
  root.visible = false;
  const shadow = createShadow(scene.shadowFrames);
  const halo = new Graphics().circle(0, 0, 1).fill(HALO_COLOR);
  halo.alpha = HALO_ALPHA;
  root.addChild(shadow.view, halo);
  // Behind the players: the real Monkey is always on top.
  layer.addChildAt(root, 0);
  let body: PlayerBody | null = null;

  return {
    draw: (state, tick) => {
      const double = monkeyDoubleOf(state, side)?.body;
      root.visible = double !== undefined;
      if (!double) return;
      const radius = hitboxRadius(double.character);
      if (!body) {
        const sheet = spriteFor(double.character);
        body = sheet ? createSpriteBody(sheet, side) : createVectorBody(scene.art, double, radius);
        root.addChild(body.root);
      }
      const floorY = floorYOf(state, side);
      placeShadow(shadow, double.x, floorY - double.y, radius * 0.85, floorY);
      halo.position.set(double.x, double.y - radius);
      halo.scale.set(radius * 1.2);
      body.update(double, state, tick);
    },
    destroy: () => {
      body?.destroy();
      root.destroy({ children: true });
    },
  };
}
