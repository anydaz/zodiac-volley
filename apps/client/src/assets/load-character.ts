import type { FrameObject } from 'pixi.js';

import { ANIMATION_NAMES, fallbackOf, type AnimationName } from './animations';
import { tagFrames } from './aseprite';
import { loadSheet } from './load-sheet';
import { CHARACTER_SPRITES, type SpriteId } from './manifest';

/** Pixi frames (texture + duration in ms) for every animation of one character. */
export type CharacterAnimations = Record<AnimationName, FrameObject[]>;

/** Loads a character's sprite sheet and turns each Aseprite tag into an animation. */
export async function loadCharacter(id: SpriteId): Promise<CharacterAnimations> {
  const entry = CHARACTER_SPRITES[id];
  const { sheet, byKey } = await loadSheet(entry.data, entry.imageUrl, `${id}.json`);
  const animations = {} as CharacterAnimations;
  for (const name of ANIMATION_NAMES) {
    // Optional animations (one animal's skill pose) borrow another one where the sheet has none.
    const fallback = fallbackOf(name);
    const tag = fallback && !sheet.tags.some((t) => t.name === name) ? fallback : name;
    animations[name] = tagFrames(sheet, tag).map((f) => {
      const texture = byKey[f.key];
      if (!texture) throw new Error(`${id}: missing texture for frame ${f.key}`);
      return { texture, time: f.durationMs };
    });
  }
  return animations;
}
