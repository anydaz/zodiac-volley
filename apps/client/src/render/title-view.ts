import { constants, hitboxRadius, type CharacterId } from '@zodiac/sim';
import { Sprite, type Container } from 'pixi.js';

import { SPRITE_ANCHOR, SPRITE_SCALE } from '../assets/animations';
import type { CharacterAnimations } from '../assets/load-character';
import { createAnimalView } from './animal-view';
import type { SpriteChoice } from './player-view';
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
/** Below this share of the hop height the animal counts as on the sand. */
const GROUND_SHARE = 0.15;
/** Above this share it shows the apex frame. */
const APEX_SHARE = 0.85;

export type TitleView = {
  draw: () => void;
  destroy: () => void;
};

/** One hop pose: where in the hop the animal is and which way it's going. */
type Hop = { y: number; height: number; isRising: boolean; tick: number };

type HopperBody = {
  readonly root: Container;
  update: (x: number, hop: Hop) => void;
  destroy: () => void;
};

function vectorBody(scene: Scene, id: CharacterId, facing: 1 | -1): HopperBody {
  const view = createAnimalView(scene.art, id);
  const radius = hitboxRadius(id);
  return {
    root: view.root,
    update: (x, hop) => {
      view.root.position.set(x, hop.y);
      view.update({
        facing,
        radius,
        isAirborne: hop.y < GROUND_Y - 1,
        isRunning: false,
        isDiving: false,
        isSpiking: false,
        isStone: false,
        isCasting: false,
        animFrame: hop.tick,
        tick: hop.tick,
      });
    },
    destroy: view.destroy,
  };
}

/** Sprite hop: idle on the sand, then the jump's rise, apex and fall frames. */
function spriteBody(animations: CharacterAnimations, facing: 1 | -1): HopperBody {
  const sprite = new Sprite(animations.idle[0]?.texture);
  sprite.anchor.set(SPRITE_ANCHOR.x, SPRITE_ANCHOR.y);
  sprite.scale.set(SPRITE_SCALE * facing, SPRITE_SCALE);
  sprite.roundPixels = true;
  return {
    root: sprite,
    update: (x, hop) => {
      sprite.position.set(x, Math.round(hop.y / SPRITE_SCALE) * SPRITE_SCALE);
      const share = hop.height / HOP_HEIGHT_PX;
      const jump = animations.jump;
      const frame =
        share < GROUND_SHARE
          ? animations.idle[0]
          : share > APEX_SHARE
            ? jump[1]
            : jump[hop.isRising ? 0 : jump.length - 1];
      if (frame && sprite.texture !== frame.texture) sprite.texture = frame.texture;
    },
    destroy: () => sprite.destroy(),
  };
}

/**
 * The title scene's hopping animals. Each uses its match sprites once they're loaded
 * (`spriteFor`), the vector animal until then.
 */
export function createTitleView(scene: Scene, spriteFor: SpriteChoice): TitleView {
  const hoppers = HOPPERS.map((h) => {
    const shadow = createShadow(scene.shadowFrames);
    scene.layers.players.addChild(shadow.view);
    return {
      ...h,
      shadow,
      radius: hitboxRadius(h.id),
      sheet: undefined as CharacterAnimations | undefined,
      body: null as HopperBody | null,
    };
  });

  const bodyOf = (h: (typeof hoppers)[number]): HopperBody => {
    const sheet = spriteFor(h.id);
    if (h.body && sheet === h.sheet) return h.body;
    h.body?.destroy();
    h.sheet = sheet;
    h.body = sheet ? spriteBody(sheet, h.facing) : vectorBody(scene, h.id, h.facing);
    scene.layers.players.addChild(h.body.root);
    return h.body;
  };

  return {
    draw: () => {
      const tick = scene.tick;
      for (const h of hoppers) {
        const angle = tick * HOP_SPEED + h.phase;
        const height = Math.abs(Math.sin(angle)) * HOP_HEIGHT_PX;
        // |sin| grows while sin and cos share a sign.
        const isRising = Math.sin(angle) * Math.cos(angle) > 0;
        const y = GROUND_Y - height;
        placeShadow(h.shadow, h.x, height, h.radius * 0.85);
        bodyOf(h).update(h.x, { y, height, isRising, tick });
      }
      scene.court.drawNet(constants.NET_CENTER_X);
    },
    destroy: () => {
      for (const h of hoppers) {
        h.shadow.view.destroy();
        h.body?.destroy();
      }
    },
  };
}
