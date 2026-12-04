import { FRAMES_PER_SECOND, type PlayerState, type Side, type SimState } from '@zodiac/sim';
import { Sprite, type Container } from 'pixi.js';

import { isLooping, SPRITE_ANCHOR, SPRITE_SCALE, type AnimationName } from '../assets/animations';
import type { CharacterAnimations } from '../assets/load-character';
import type { AnimalArt } from './animal-art';
import { createAnimalView } from './animal-view';
import { facingOf, isRunning } from './player-motion';
import { animationFor, frameIndexAt, jumpFrameIndex } from './sprite-animation';

/** How a player's animal is drawn: the vector placeholder or a sprite sheet. */
export type PlayerBody = {
  /** Positioned at the player's feet by the body itself. */
  readonly root: Container;
  update: (p: PlayerState, state: SimState, tick: number) => void;
  destroy: () => void;
};

/** The prototype's vector animal, posed from the player's state. */
export function createVectorBody(art: AnimalArt, p: PlayerState, radius: number): PlayerBody {
  const view = createAnimalView(art, p.character);
  return {
    root: view.root,
    update: (player, state, tick) => {
      view.root.position.set(player.x, player.y);
      view.update({
        facing: facingOf(player.side),
        radius,
        isAirborne: player.isAirborne,
        isRunning: isRunning(player, state),
        isDiving: player.dive !== null,
        isSpiking: player.spikeFrames > 0,
        isStone: player.stoneFrames > 0,
        isCasting: player.castFrames > 0,
        animFrame: state.frame,
        tick,
      });
    },
    destroy: view.destroy,
  };
}

/** Petrified sprites are tinted grey and frozen on their current frame. */
const STONE_TINT = '#a4a4a4';
const MS_PER_FRAME = 1000 / FRAMES_PER_SECOND;

/** A sprite-sheet animal (P2.10). Animations advance with sim frames, not wall time. */
export function createSpriteBody(animations: CharacterAnimations, side: Side): PlayerBody {
  const sprite = new Sprite(animations.idle[0]?.texture);
  sprite.anchor.set(SPRITE_ANCHOR.x, SPRITE_ANCHOR.y);
  sprite.scale.set(SPRITE_SCALE * facingOf(side), SPRITE_SCALE);
  sprite.roundPixels = true;

  let current: AnimationName | null = null;
  let startFrame = 0;
  let durationsMs: number[] = [];

  return {
    root: sprite,
    update: (p, state) => {
      sprite.position.set(p.x, p.y);
      const isStone = p.stoneFrames > 0;
      sprite.tint = isStone ? STONE_TINT : '#ffffff';
      if (isStone) return;

      const name = animationFor(p, state);
      if (name !== current) {
        current = name;
        startFrame = state.frame;
        durationsMs = animations[name].map((f) => f.time);
      }
      const frames = animations[name];
      const index =
        name === 'jump'
          ? jumpFrameIndex(p.vy, frames.length)
          : frameIndexAt(durationsMs, (state.frame - startFrame) * MS_PER_FRAME, isLooping(name));
      const frame = frames[index];
      if (frame && sprite.texture !== frame.texture) sprite.texture = frame.texture;
    },
    // Textures belong to the sprite library and are shared.
    destroy: () => sprite.destroy(),
  };
}
