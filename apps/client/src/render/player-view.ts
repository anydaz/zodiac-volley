import {
  constants,
  FRAMES_PER_SECOND,
  hitboxRadius,
  type CharacterId,
  type PlayerState,
  type Side,
  type SimState,
} from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import type { CharacterAnimations } from '../assets/load-character';
import type { PixelFont } from '../assets/pixel-font';
import type { AnimalArt } from './animal-art';
import { createPixelText } from './pixel-text';
import type { MatchText } from './match-text';
import { createSpriteBody, createVectorBody, type PlayerBody } from './player-body';
import { createShadow, placeShadow } from './shadow';

const { GROUND_Y } = constants;

/** Which sprite sheet draws a character in matches, or `undefined` for the vector animal. */
export type SpriteChoice = (id: CharacterId) => CharacterAnimations | undefined;

export type PlayerView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

const hasMoonLeap = (state: SimState, side: Side): boolean =>
  state.effects.some((e) => e.kind === 'moonLeap' && e.owner === side);

/** One player: shadow, skill glows, the animal and the petrify countdown. */
export function createPlayerView(
  art: AnimalArt,
  font: PixelFont,
  layer: Container,
  player: PlayerState,
  text: MatchText,
  spriteFor: SpriteChoice,
): PlayerView {
  const { side, character } = player;
  const radius = hitboxRadius(character);
  const root = new Container();
  const shadow = createShadow();
  const glow = new Graphics().circle(0, 0, 1).fill('#ffffff');
  const stoneTimer = createPixelText(font, { color: '#dddddd' });
  root.addChild(shadow, glow, stoneTimer.root);
  layer.addChild(root);

  // The body is rebuilt when the sprite choice changes (dev toggle F3), between frames.
  let sheet: CharacterAnimations | undefined;
  let body: PlayerBody | null = null;
  const bodyFor = (p: PlayerState): PlayerBody => {
    const wanted = spriteFor(character);
    if (body && wanted === sheet) return body;
    body?.destroy();
    sheet = wanted;
    body = sheet ? createSpriteBody(sheet, side) : createVectorBody(art, p, radius);
    root.addChildAt(body.root, root.getChildIndex(stoneTimer.root));
    return body;
  };

  return {
    draw: (state, tick) => {
      const p = state.players[side];
      placeShadow(shadow, p.x, GROUND_Y - p.y, radius * 0.85);

      // Wind-up glow pulses; Moon Leap's glow is steady.
      glow.position.set(p.x, p.y - radius);
      if (p.castFrames > 0) {
        glow.visible = true;
        glow.tint = '#ffe65a';
        glow.alpha = 0.35 + Math.sin(tick * 0.6) * 0.2;
        glow.scale.set(radius * 1.4);
      } else if (hasMoonLeap(state, side)) {
        glow.visible = true;
        glow.tint = '#fffad2';
        glow.alpha = 0.3;
        glow.scale.set(radius * 1.3);
      } else {
        glow.visible = false;
      }

      bodyFor(p).update(p, state, tick);

      stoneTimer.root.visible = p.stoneFrames > 0;
      if (stoneTimer.root.visible) {
        stoneTimer.set(text.seconds((p.stoneFrames / FRAMES_PER_SECOND).toFixed(1)));
        stoneTimer.root.position.set(
          Math.round(p.x / 2) * 2,
          Math.round((p.y - radius * 2 - 40) / 2) * 2,
        );
      }
    },
    destroy: () => {
      body?.destroy();
      root.destroy({ children: true });
    },
  };
}
