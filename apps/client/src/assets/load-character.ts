import { Assets, Spritesheet, type FrameObject, type SpritesheetData, type Texture } from 'pixi.js';

import { ANIMATION_NAMES, type AnimationName } from './animations';
import { parseAsepriteSheet, tagFrames } from './aseprite';
import { CHARACTER_SPRITES, type CharacterId } from './manifest';

/** Pixi frames (texture + duration in ms) for every animation of one character. */
export type CharacterAnimations = Record<AnimationName, FrameObject[]>;

/** Loads a character's sprite sheet and turns each Aseprite tag into an animation. */
export async function loadCharacter(id: CharacterId): Promise<CharacterAnimations> {
  const entry = CHARACTER_SPRITES[id];
  const sheet = parseAsepriteSheet(entry.data, `${id}.json`);
  const texture = await Assets.load<Texture>(entry.imageUrl);

  const data: SpritesheetData = {
    frames: Object.fromEntries(
      sheet.frames.map((f) => [
        f.key,
        {
          frame: f.frame,
          sourceSize: { w: f.frame.w, h: f.frame.h },
          spriteSourceSize: { x: 0, y: 0, w: f.frame.w, h: f.frame.h },
        },
      ]),
    ),
    meta: { scale: 1 },
  };
  const spritesheet = new Spritesheet(texture, data);
  await spritesheet.parse();

  const animations = {} as CharacterAnimations;
  for (const name of ANIMATION_NAMES) {
    animations[name] = tagFrames(sheet, name).map((f) => {
      const frameTexture = spritesheet.textures[f.key];
      if (!frameTexture) throw new Error(`${id}: missing texture for frame ${f.key}`);
      return { texture: frameTexture, time: f.durationMs };
    });
  }
  return animations;
}
