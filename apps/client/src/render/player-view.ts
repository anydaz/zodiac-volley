import {
  floorYOf,
  FRAMES_PER_SECOND,
  hitboxRadius,
  isClawStunned,
  type CharacterId,
  type PlayerState,
  type Side,
  type SimState,
} from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import type { CharacterAnimations } from '../assets/load-character';
import { createPixelText } from './pixel-text';
import type { MatchText } from './match-text';
import { createSpriteBody, createVectorBody, type PlayerBody } from './player-body';
import type { Scene } from './scene';
import { createShadow, placeShadow } from './shadow';

/** Which sprite sheet draws a character in matches, or `undefined` for the vector animal. */
export type SpriteChoice = (id: CharacterId) => CharacterAnimations | undefined;

export type PlayerView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

const hasMoonLeap = (state: SimState, side: Side): boolean =>
  state.effects.some((e) => e.kind === 'moonLeap' && e.owner === side);

// Stunned after a Tiger's claw: little stars circling over the head.
const STUN_STAR_COUNT = 3;
const STUN_ORBIT_X = 22;
const STUN_ORBIT_Y = 5;
const STUN_SPIN_PER_TICK = 0.18;

function createStunStars(): Container {
  const stars = new Container();
  for (let i = 0; i < STUN_STAR_COUNT; i++) {
    stars.addChild(
      new Graphics().star(0, 0, 4, 8, 3).fill('#ffe65a').stroke({ width: 1, color: '#7a4a00' }),
    );
  }
  return stars;
}

function placeStunStars(stars: Container, x: number, y: number, tick: number): void {
  stars.children.forEach((star, i) => {
    const angle = tick * STUN_SPIN_PER_TICK + (i * 2 * Math.PI) / STUN_STAR_COUNT;
    star.position.set(
      Math.round((x + Math.cos(angle) * STUN_ORBIT_X) / 2) * 2,
      Math.round((y + Math.sin(angle) * STUN_ORBIT_Y) / 2) * 2,
    );
    // The ones behind the head look smaller.
    star.scale.set(Math.sin(angle) >= 0 ? 1 : 0.7);
  });
}

/** One player: shadow, skill glows, the animal, the petrify countdown and the claw stun stars. */
export function createPlayerView(
  scene: Scene,
  layer: Container,
  player: PlayerState,
  text: MatchText,
  spriteFor: SpriteChoice,
): PlayerView {
  const { side, character } = player;
  const radius = hitboxRadius(character);
  const root = new Container();
  const { art, font } = scene;
  const shadow = createShadow(scene.shadowFrames);
  const glow = new Graphics().circle(0, 0, 1).fill('#ffffff');
  const stoneTimer = createPixelText(font, { color: '#dddddd' });
  const stunStars = createStunStars();
  root.addChild(shadow.view, glow, stoneTimer.root, stunStars);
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
      const floorY = floorYOf(state, side);
      placeShadow(shadow, p.x, floorY - p.y, radius * 0.85, floorY);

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

      stunStars.visible = isClawStunned(state, side);
      if (stunStars.visible) placeStunStars(stunStars, p.x, p.y - radius * 2 - 8, tick);
    },
    destroy: () => {
      body?.destroy();
      root.destroy({ children: true });
    },
  };
}
