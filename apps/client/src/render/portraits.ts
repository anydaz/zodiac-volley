import { CHARACTER_IDS, hitboxRadius, type CharacterId } from '@zodiac/sim';
import { Container, Rectangle, type Renderer } from 'pixi.js';

import type { AnimalArt } from './animal-art';
import { createAnimalView } from './animal-view';

/** Portrait image size in world px: room for the Ox's horns and the Rabbit's ears. */
export const PORTRAIT_WIDTH_PX = 160;
export const PORTRAIT_HEIGHT_PX = 150;
/** Cards show animals a little smaller than on court (prototype select screen). */
const PORTRAIT_SCALE = 0.95;
const FEET_MARGIN_PX = 8;

/**
 * Each animal drawn once into a PNG data URL, so the Svelte select screen can show the
 * in-game art without touching Pixi. Bigger animals stay bigger, like on court.
 */
export async function renderPortraits(
  renderer: Renderer,
  art: AnimalArt,
  resolution: number,
): Promise<Record<CharacterId, string>> {
  const entries = await Promise.all(
    CHARACTER_IDS.map(async (id) => {
      const frame = new Container();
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
      const url = await renderer.extract.base64({
        target: frame,
        frame: new Rectangle(0, 0, PORTRAIT_WIDTH_PX, PORTRAIT_HEIGHT_PX),
        resolution,
      });
      frame.destroy({ children: true });
      return [id, url] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<CharacterId, string>;
}
