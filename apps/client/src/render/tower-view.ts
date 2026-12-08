import { hairCloneTowerOf, hitboxRadius, type Side, type SimState } from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import { createSpriteBody, createVectorBody, type PlayerBody } from './player-body';
import type { SpriteChoice } from './player-view';
import type { Scene } from './scene';

/** The clones read as copies: see-through, with a pale halo. Lower = more ghostly. */
const CLONE_ALPHA = 0.6;
const HALO_COLOR = '#dff4ff';
const HALO_ALPHA = 0.35;

export type TowerView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

type CloneView = { root: Container; halo: Graphics; body: PlayerBody };

/**
 * A Monkey's Hair Clone tower for `side`: each clone drawn as the Monkey's own art, translucent,
 * over a pale halo, standing on the head of the body below. Hidden while no tower is up. The
 * clone bodies are built on first use.
 */
export function createTowerView(
  scene: Scene,
  layer: Container,
  side: Side,
  spriteFor: SpriteChoice,
): TowerView {
  const root = new Container();
  root.visible = false;
  // Behind the players: the real Monkey is always on top.
  layer.addChildAt(root, 0);
  const views: CloneView[] = [];

  return {
    draw: (state, tick) => {
      const tower = hairCloneTowerOf(state, side);
      root.visible = tower !== undefined;
      if (!tower) return;
      tower.clones.forEach((clone, i) => {
        const radius = hitboxRadius(clone.character);
        let view = views[i];
        if (!view) {
          const sheet = spriteFor(clone.character);
          const body = sheet
            ? createSpriteBody(sheet, side)
            : createVectorBody(scene.art, clone, radius);
          const halo = new Graphics().circle(0, 0, 1).fill(HALO_COLOR);
          halo.alpha = HALO_ALPHA;
          const cloneRoot = new Container();
          cloneRoot.alpha = CLONE_ALPHA;
          cloneRoot.addChild(halo, body.root);
          root.addChild(cloneRoot);
          view = { root: cloneRoot, halo, body };
          views[i] = view;
        }
        view.halo.position.set(clone.x, clone.y - radius);
        view.halo.scale.set(radius * 1.2);
        view.body.update(clone, state, tick);
      });
    },
    destroy: () => {
      for (const view of views) view.body.destroy();
      root.destroy({ children: true });
    },
  };
}
