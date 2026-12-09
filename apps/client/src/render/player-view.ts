import {
  floorYOf,
  FRAMES_PER_SECOND,
  hitboxRadius,
  mudOn,
  panicOn,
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

// Panicked by a Tiger's roar: fur on end, a sweat drop, and a nervous shiver.
const PANIC_FUR_COUNT = 5;
const PANIC_SHIVER_PX = 2;
const PANIC_SHIVER_EVERY_TICKS = 3;

function createPanicMarks(): Container {
  const marks = new Container();
  // Fur standing on end: short spikes fanned over the head.
  const fur = new Graphics();
  for (let i = 0; i < PANIC_FUR_COUNT; i++) {
    const angle = Math.PI * (1.2 + (0.6 * i) / (PANIC_FUR_COUNT - 1));
    const x = Math.cos(angle) * 10;
    const y = Math.sin(angle) * 10;
    fur.moveTo(x, y).lineTo(x * 1.8, y * 1.8);
  }
  fur.stroke({ width: 2, color: '#3a2410' });
  const drop = new Graphics()
    .moveTo(0, -7)
    .bezierCurveTo(5, 0, 4, 5, 0, 5)
    .bezierCurveTo(-4, 5, -5, 0, 0, -7)
    .fill('#8fd3ff')
    .stroke({ width: 1, color: '#2a6a9a' });
  drop.position.set(18, 6);
  marks.addChild(fur, drop);
  return marks;
}

// Stuck in a Pig's mud: brown splats caked on the feet.
const MUD_SPLATS: readonly (readonly [number, number, number])[] = [
  [-14, -3, 5],
  [-5, -1, 4],
  [6, -2, 5],
  [15, -1, 3],
  [0, -8, 3],
];

function createMudSplats(radius: number): Graphics {
  const g = new Graphics();
  const spread = radius / 40;
  for (const [x, y, r] of MUD_SPLATS) g.circle(x * spread, y, r);
  g.fill('#7c5432').stroke({ width: 1, color: '#573b23' });
  for (const [x, y, r] of MUD_SPLATS) g.circle(x * spread - 1, y - 1, r * 0.35);
  g.fill('#a87b52');
  return g;
}

/**
 * One player: shadow, skill glows, the animal, the petrify countdown, a roar's panic and mud on
 * the feet.
 */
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
  const panicMarks = createPanicMarks();
  const mudSplats = createMudSplats(radius);
  root.addChild(shadow.view, glow, stoneTimer.root, panicMarks, mudSplats);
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

      const isPanicked = panicOn(state, side) !== undefined;
      panicMarks.visible = isPanicked;
      // The shiver moves the whole player (body, glow, marks) but not where the sim has them.
      const shiver = Math.floor(tick / PANIC_SHIVER_EVERY_TICKS) % 2 === 0 ? 1 : -1;
      root.position.x = isPanicked ? shiver * PANIC_SHIVER_PX : 0;
      if (isPanicked) {
        panicMarks.position.set(Math.round(p.x / 2) * 2, Math.round((p.y - radius * 2) / 2) * 2);
      }

      mudSplats.visible = mudOn(state, side) !== undefined;
      if (mudSplats.visible)
        mudSplats.position.set(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2);
    },
    destroy: () => {
      body?.destroy();
      root.destroy({ children: true });
    },
  };
}
