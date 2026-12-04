import { CHARACTER_IDS, hitboxRadius, type CharacterId } from '@zodiac/sim';
import { Container, Rectangle, Sprite, type Renderer } from 'pixi.js';

import { SPRITE_ANCHOR, SPRITE_SCALE } from '../assets/animations';
import type { Portrait } from '../lib/portrait';

import type { AnimalArt } from './animal-art';
import { createAnimalView } from './animal-view';
import type { SpriteChoice } from './player-view';

/** Portrait image size in world px: room for the Ox's horns and the Rabbit's ears. */
export const PORTRAIT_WIDTH_PX = 160;
export const PORTRAIT_HEIGHT_PX = 150;
/** Cards show animals a little smaller than on court (prototype select screen). */
const PORTRAIT_SCALE = 0.95;
const FEET_MARGIN_PX = 8;

/**
 * Each animal drawn once into a PNG data URL, so the Svelte select screen can show the
 * in-game art without touching Pixi. Characters with match sprites use their first idle
 * frame at the in-game 2× (whole pixels, so the card can scale it crisply); the others use
 * the vector animal. Bigger animals stay bigger, like on court.
 */
export async function renderPortraits(
  renderer: Renderer,
  art: AnimalArt,
  resolution: number,
  spriteFor: SpriteChoice = () => undefined,
): Promise<Record<CharacterId, Portrait>> {
  const extract = async (frame: Container): Promise<string> => {
    const url = await renderer.extract.base64({
      target: frame,
      frame: new Rectangle(0, 0, PORTRAIT_WIDTH_PX, PORTRAIT_HEIGHT_PX),
      resolution,
    });
    frame.destroy({ children: true });
    return url;
  };

  const entries = await Promise.all(
    CHARACTER_IDS.map(async (id): Promise<readonly [CharacterId, Portrait]> => {
      const frame = new Container();
      const idle = spriteFor(id)?.idle[0];
      if (idle) {
        const sprite = new Sprite(idle.texture);
        sprite.anchor.set(SPRITE_ANCHOR.x, SPRITE_ANCHOR.y);
        sprite.scale.set(SPRITE_SCALE);
        sprite.position.set(PORTRAIT_WIDTH_PX / 2, PORTRAIT_HEIGHT_PX - FEET_MARGIN_PX);
        frame.addChild(sprite);
        return [id, { url: await extract(frame), isPixelArt: true }];
      }
      const view = createAnimalView(art, id);
      view.root.position.set(PORTRAIT_WIDTH_PX / 2, PORTRAIT_HEIGHT_PX - FEET_MARGIN_PX);
      view.update({
        facing: 1,
        radius: hitboxRadius(id) * PORTRAIT_SCALE,
        isAirborne: false,
        isRunning: false,
        isDiving: false,
        isSpiking: false,
        isStone: false,
        isCasting: false,
        animFrame: 0,
        tick: 0,
      });
      frame.addChild(view.root);
      return [id, { url: await extract(frame), isPixelArt: false }];
    }),
  );
  return Object.fromEntries(entries) as Record<CharacterId, Portrait>;
}
