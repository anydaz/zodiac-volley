import { hitboxCentreAboveFeet, hitboxRadius, isCharacterId, radiusOf } from '@zodiac/sim';
import { Application, Container, Graphics, Text, TextureStyle, type FrameObject } from 'pixi.js';

import { SPRITE_FRAME_PX, SPRITE_SCALE, type AnimationName } from '../../assets/animations';
import { loadCharacter, type CharacterAnimations } from '../../assets/load-character';
import { ART_ONLY_SIZES, type SpriteId } from '../../assets/manifest';
import {
  createCharacterView,
  type CharacterView,
  type Facing,
} from '../../render/create-character-view';

export type LabBackground = 'court' | 'dark' | 'light' | 'checker';

export type SpriteLabOptions = {
  character: SpriteId;
  /** One cell per animation, in this order. */
  animations: readonly AnimationName[];
  /** Multiplier on top of game scale: 1 = exactly as in a match. */
  zoom: number;
  facing: Facing;
  background: LabBackground;
  showHitbox: boolean;
  playing: boolean;
  /** Playback speed multiplier (1 = the durations set in Aseprite). */
  speed: number;
  /** Frame shown while paused (0-based, clamped per animation). */
  frame: number;
  /** Replay one-shot animations (spike, dive…) instead of holding the last frame. */
  loopAll: boolean;
};

export type FrameInfo = {
  animation: AnimationName;
  frame: number;
  frameCount: number;
  durationMs: number;
};

export type SpriteLab = {
  update: (options: SpriteLabOptions) => Promise<void>;
  destroy: () => void;
};

const COLUMNS = 3;
const LABEL_HEIGHT_PX = 22;
const GAP_PX = 12;
const ANCHOR_X_ART_PX = 32;
const ANCHOR_Y_ART_PX = 60;

/** Sim hitbox (world px) for any sheet; art-only animals use the size stat they will get. */
function hitboxOf(id: SpriteId, isDiving: boolean): { radius: number; centreAboveFeet: number } {
  if (isCharacterId(id)) {
    return { radius: hitboxRadius(id), centreAboveFeet: hitboxCentreAboveFeet(id, isDiving) };
  }
  const radius = radiusOf(ART_ONLY_SIZES[id]);
  return { radius, centreAboveFeet: isDiving ? radius * 0.5 : radius };
}

const BACKGROUNDS: Record<Exclude<LabBackground, 'checker' | 'court'>, string> = {
  dark: '#1b2330',
  light: '#f4f1ea',
};

/**
 * Dev tool (PLAN A5): renders a character's animations with the game's own loader and view,
 * plus hitbox, anchor and ground-line overlays. Used by the Storybook Sprite Lab stories.
 */
export async function createSpriteLab(
  host: HTMLElement,
  onFrame: (info: FrameInfo) => void,
): Promise<SpriteLab> {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({
    width: 1,
    height: 1,
    antialias: false,
    backgroundAlpha: 0,
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
  });
  host.appendChild(app.canvas);

  const cache = new Map<SpriteId, CharacterAnimations>();
  let scene: Container | undefined;
  let views: { name: AnimationName; view: CharacterView; frames: FrameObject[] }[] = [];
  let sceneKey = '';
  let generation = 0;

  const animationsFor = async (id: SpriteId): Promise<CharacterAnimations> => {
    const cached = cache.get(id);
    if (cached) return cached;
    const loaded = await loadCharacter(id);
    cache.set(id, loaded);
    return loaded;
  };

  // AnimatedSprite keeps durations internally, so read them from the loaded frames.
  const reportFrame = (name: AnimationName, view: CharacterView, frames: FrameObject[]): void => {
    const frame = view.sprite.currentFrame;
    onFrame({
      animation: name,
      frame,
      frameCount: frames.length,
      durationMs: frames[frame]?.time ?? 0,
    });
  };

  const build = (o: SpriteLabOptions, animations: CharacterAnimations): void => {
    for (const { view } of views) view.destroy();
    scene?.destroy({ children: true });
    views = [];

    const cellPx = SPRITE_FRAME_PX * SPRITE_SCALE * o.zoom;
    const pxPerArt = SPRITE_SCALE * o.zoom;
    const columns = Math.min(COLUMNS, o.animations.length);
    const rows = Math.ceil(o.animations.length / columns);
    const width = columns * cellPx + (columns - 1) * GAP_PX;
    // Labels only in the grid: a single cell is named by the HTML line under the canvas,
    // and keeping text out of the canvas keeps screenshots font-independent (A7).
    const hasLabels = o.animations.length > 1;
    const labelPx = hasLabels ? LABEL_HEIGHT_PX : 0;
    const height = rows * (cellPx + labelPx) + (rows - 1) * GAP_PX;
    app.renderer.resize(width, height);

    scene = new Container();
    o.animations.forEach((name, i) => {
      const x = (i % columns) * (cellPx + GAP_PX);
      const y = Math.floor(i / columns) * (cellPx + labelPx + GAP_PX);
      const feetX = x + ANCHOR_X_ART_PX * pxPerArt;
      const feetY = y + ANCHOR_Y_ART_PX * pxPerArt;

      const bg = new Graphics();
      if (o.background === 'checker') {
        const sq = 4 * pxPerArt;
        for (let cy = 0; cy < cellPx; cy += sq) {
          for (let cx = 0; cx < cellPx; cx += sq) {
            const isDark = (cx / sq + cy / sq) % 2 === 0;
            bg.rect(x + cx, y + cy, sq, sq).fill(isDark ? '#bdbdbd' : '#e6e6e6');
          }
        }
      } else if (o.background === 'court') {
        bg.rect(x, y, cellPx, feetY - y).fill('#7cc8f0');
        bg.rect(x, feetY, cellPx, y + cellPx - feetY).fill('#e8cf8f');
      } else {
        bg.rect(x, y, cellPx, cellPx).fill(BACKGROUNDS[o.background]);
      }

      const view = createCharacterView(animations, o.facing);
      view.sprite.scale.set(pxPerArt * o.facing, pxPerArt);
      view.sprite.position.set(feetX, feetY);
      view.play(name);
      if (o.loopAll) view.sprite.loop = true;
      view.sprite.onFrameChange = () => {
        if (o.animations.length === 1) reportFrame(name, view, animations[name]);
      };

      const overlay = new Graphics();
      if (o.showHitbox) {
        const hitbox = hitboxOf(o.character, name.startsWith('dive'));
        overlay
          .circle(feetX, feetY - hitbox.centreAboveFeet * o.zoom, hitbox.radius * o.zoom)
          .stroke({ color: '#ff00ff', width: 1.5, alpha: 0.9 })
          .moveTo(x, feetY + 0.5)
          .lineTo(x + cellPx, feetY + 0.5)
          .stroke({ color: '#ff00ff', width: 1, alpha: 0.5 })
          .moveTo(feetX - 4, feetY)
          .lineTo(feetX + 4, feetY)
          .moveTo(feetX, feetY - 4)
          .lineTo(feetX, feetY + 4)
          .stroke({ color: '#ff00ff', width: 1.5 });
      }

      if (hasLabels) {
        const label = new Text({
          text: name,
          style: { fill: '#8a93a3', fontFamily: 'system-ui, sans-serif', fontSize: 13 },
        });
        label.position.set(x, y + cellPx + 4);
        scene?.addChild(label);
      }

      const mask = new Graphics().rect(x, y, cellPx, cellPx).fill('#ffffff');
      const cell = new Container();
      cell.addChild(bg, view.sprite, overlay);
      cell.mask = mask;
      scene?.addChild(cell, mask);
      views.push({ name, view, frames: animations[name] });
    });
    app.stage.addChild(scene);
  };

  const applyPlayback = (o: SpriteLabOptions): void => {
    for (const { name, view, frames } of views) {
      view.sprite.animationSpeed = o.speed;
      if (o.playing) {
        if (!view.sprite.playing) view.sprite.play();
      } else {
        view.sprite.gotoAndStop(Math.min(Math.max(0, o.frame), view.sprite.totalFrames - 1));
        if (o.animations.length === 1) reportFrame(name, view, frames);
      }
    }
  };

  return {
    update: async (o) => {
      const myGeneration = ++generation;
      const key = JSON.stringify([
        o.character,
        o.animations,
        o.zoom,
        o.facing,
        o.background,
        o.showHitbox,
        o.loopAll,
      ]);
      if (key !== sceneKey) {
        const animations = await animationsFor(o.character);
        // A newer update arrived while loading: let it win.
        if (myGeneration !== generation) return;
        sceneKey = key;
        build(o, animations);
      }
      applyPlayback(o);
    },
    destroy: () => {
      generation++;
      for (const { view } of views) view.destroy();
      app.destroy(true, { children: true });
    },
  };
}
