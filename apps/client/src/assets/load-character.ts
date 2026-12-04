import type { FrameObject } from 'pixi.js';

import { ANIMATION_NAMES, type AnimationName } from './animations';
import { tagFrames } from './aseprite';
import { loadSheet } from './load-sheet';
import { CHARACTER_SPRITES, type CharacterId } from './manifest';

/** Pixi frames (texture + duration in ms) for every animation of one character. */
export type CharacterAnimations = Record<AnimationName, FrameObject[]>;

/** Loads a character's sprite sheet and turns each Aseprite tag into an animation. */
export async function loadCharacter(id: CharacterId): Promise<CharacterAnimations> {
  const entry = CHARACTER_SPRITES[id];
  const { sheet, byKey } = await loadSheet(entry.data, entry.imageUrl, `${id}.json`);
  const animations = {} as CharacterAnimations;
  for (const name of ANIMATION_NAMES) {
    animations[name] = tagFrames(sheet, name).map((f) => {
      const texture = byKey[f.key];
      if (!texture) throw new Error(`${id}: missing texture for frame ${f.key}`);
      return { texture, time: f.durationMs };
    });
  }
  return animations;
}
