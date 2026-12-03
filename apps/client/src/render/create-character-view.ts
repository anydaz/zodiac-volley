import { AnimatedSprite } from 'pixi.js';

import { isLooping, SPRITE_ANCHOR, SPRITE_SCALE, type AnimationName } from '../assets/animations';
import type { CharacterAnimations } from '../assets/load-character';

/** 1 = facing right (left-hand player), -1 = facing left (right-hand player). */
export type Facing = 1 | -1;

export type CharacterView = {
  sprite: AnimatedSprite;
  play: (name: AnimationName) => void;
  destroy: () => void;
};

/** One character sprite: feet on its position, mirrored for the right-hand player. */
export function createCharacterView(
  animations: CharacterAnimations,
  facing: Facing,
): CharacterView {
  const sprite = new AnimatedSprite(animations.idle);
  sprite.anchor.set(SPRITE_ANCHOR.x, SPRITE_ANCHOR.y);
  sprite.scale.set(SPRITE_SCALE * facing, SPRITE_SCALE);
  sprite.roundPixels = true;

  const play = (name: AnimationName): void => {
    sprite.textures = animations[name];
    sprite.loop = isLooping(name);
    sprite.gotoAndPlay(0);
  };
  play('idle');

  return { sprite, play, destroy: () => sprite.destroy() };
}
