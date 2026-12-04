import { constants } from '@zodiac/sim';
import { Container, Graphics, Sprite, TilingSprite } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';
import type { CourtArt } from '../assets/court-art';

const { GROUND_Y, NET_CENTER_X, WORLD_WIDTH } = constants;

const CLOUD_COUNT = 6;
/** Foam rows over the sea: world y of each line's middle, and art px per tick it scrolls. */
const WAVE_ROWS = [
  { y: 385, speed: 0.3 },
  { y: 403, speed: 0.45 },
  { y: 421, speed: 0.6 },
] as const;
/**
 * Furrows the Ox's Plow leaves in the sand: art-px row of each groove's top, shaded inside with
 * a sunlit lip below (sand colours from court.lua).
 */
const FURROW_ROWS = [226, 232, 238, 244] as const;
const FURROW_SHADE = '#c79f58';
const FURROW_LIP = '#f8e2a4';

type Cloud = { view: Sprite; speed: number; x: number };

export type CourtView = {
  readonly root: Container;
  /** Visual time: clouds drift, waves roll (also on menus and while paused). */
  tick: (tick: number) => void;
  /** Net position and the furrows the Ox's Plow leaves behind. */
  drawNet: (netX: number) => void;
  destroy: () => void;
};

const randomCloudY = (): number => 2 * Math.round(10 + Math.random() * 55);

/** Snap to whole art px so the pixel art never lands between screen pixels. */
const snap = (worldPx: number): number => Math.round(worldPx / SPRITE_SCALE) * SPRITE_SCALE;

/**
 * The beach court as pixel art (tools/aseprite/art/court.lua): backdrop, drifting clouds,
 * scrolling foam, the net and Plow furrows. Same layout as the prototype's vector court.
 */
export function createCourtView(art: CourtArt): CourtView {
  const root = new Container();

  const backdrop = new Sprite(art.backdrop);
  backdrop.scale.set(SPRITE_SCALE);

  const clouds: Cloud[] = Array.from({ length: CLOUD_COUNT }, (_, i) => {
    const texture = art.clouds[i % art.clouds.length] ?? art.backdrop;
    const view = new Sprite(texture);
    view.scale.set(SPRITE_SCALE);
    const x = i * 150 + Math.random() * 80;
    view.position.set(snap(x), randomCloudY());
    // Smaller clouds are further away: slower.
    const speed = 0.4 - (i % art.clouds.length) * 0.1 + Math.random() * 0.08;
    return { view, speed, x };
  });

  const waves = WAVE_ROWS.map((row, i) => {
    const strip = new TilingSprite({
      texture: art.foam,
      width: WORLD_WIDTH / SPRITE_SCALE,
      height: art.foam.height,
    });
    strip.scale.set(SPRITE_SCALE);
    strip.position.set(0, row.y - art.foam.height);
    strip.tilePosition.x = i * 11;
    return strip;
  });

  const furrows = new Graphics();
  const net = new Sprite(art.net);
  net.anchor.set(0.5, 1);
  net.scale.set(SPRITE_SCALE);
  net.position.set(NET_CENTER_X, GROUND_Y);

  root.addChild(backdrop, ...clouds.map((c) => c.view), ...waves, furrows, net);

  let furrowNetX = NET_CENTER_X;

  return {
    root,
    tick: (tick) => {
      for (const cloud of clouds) {
        cloud.x += cloud.speed;
        if (cloud.x > WORLD_WIDTH + 20) {
          cloud.x = -cloud.view.width - 20;
          cloud.view.y = randomCloudY();
        }
        cloud.view.x = snap(cloud.x);
      }
      waves.forEach((strip, i) => {
        const row = WAVE_ROWS[i];
        if (row) strip.tilePosition.x = Math.round(i * 11 + tick * row.speed);
      });
    },
    drawNet: (netX) => {
      net.x = snap(netX);
      if (netX === furrowNetX) return;
      furrowNetX = netX;
      furrows.clear();
      if (Math.abs(netX - NET_CENTER_X) <= 1) return;
      const from = snap(Math.min(netX, NET_CENTER_X));
      const width = snap(Math.abs(netX - NET_CENTER_X));
      for (const row of FURROW_ROWS) furrows.rect(from, row * SPRITE_SCALE, width, SPRITE_SCALE);
      furrows.fill(FURROW_SHADE);
      for (const row of FURROW_ROWS) {
        furrows.rect(from, (row + 1) * SPRITE_SCALE, width, SPRITE_SCALE);
      }
      furrows.fill(FURROW_LIP);
    },
    destroy: () => root.destroy({ children: true }),
  };
}
