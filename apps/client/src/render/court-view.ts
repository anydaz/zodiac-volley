import { constants } from '@zodiac/sim';
import { Container, FillGradient, Graphics } from 'pixi.js';

import { blob } from './shapes';

const { GROUND_Y, NET_CENTER_X, NET_HALF_WIDTH, NET_TOP_Y, WORLD_HEIGHT, WORLD_WIDTH } = constants;

/** Top of the sea strip behind the court. */
const SEA_TOP_Y = 372;
const CLOUD_COUNT = 6;
const SAND_DOT_COUNT = 140;
const WAVE_ROWS = 3;

type Cloud = { view: Graphics; speed: number };

export type CourtView = {
  readonly root: Container;
  /** Visual time: clouds drift, waves roll (also on menus and while paused). */
  tick: (tick: number) => void;
  /** Net position and the furrows the Ox's Plow leaves behind. */
  drawNet: (netX: number) => void;
  destroy: () => void;
};

const randomCloudY = (): number => 30 + Math.random() * 110;

function drawCloud(): Graphics {
  const g = new Graphics();
  // Four puffs, each filled on its own so overlaps read slightly denser, like the prototype.
  for (const [x, y, r] of [
    [0, 0, 26],
    [26, -10, 30],
    [56, 0, 24],
    [28, 8, 26],
  ] as const) {
    g.circle(x, y, r).fill({ color: '#ffffff', alpha: 0.92 });
  }
  return g;
}

function drawSky(g: Graphics): void {
  const sky = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: GROUND_Y },
    textureSpace: 'global',
    colorStops: [
      { offset: 0, color: '#4fb3f6' },
      { offset: 1, color: '#bfe8ff' },
    ],
  });
  g.rect(0, 0, WORLD_WIDTH, GROUND_Y).fill(sky);
  blob(g, 690, 70, 34, 34, '#fff7c2');
  g.circle(690, 70, 46).fill({ color: '#fff7c2', alpha: 0.25 });
}

function drawHillsAndSea(g: Graphics): void {
  g.moveTo(0, 360)
    .quadraticCurveTo(120, 250, 250, 330)
    .quadraticCurveTo(360, 230, 520, 320)
    .quadraticCurveTo(650, 240, 800, 330)
    .lineTo(WORLD_WIDTH, GROUND_Y)
    .lineTo(0, GROUND_Y)
    .closePath()
    .fill('#7fbf6a');
  const sea = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 360 },
    end: { x: 0, y: GROUND_Y },
    textureSpace: 'global',
    colorStops: [
      { offset: 0, color: '#3a9bdc' },
      { offset: 1, color: '#6cc4f0' },
    ],
  });
  g.rect(0, SEA_TOP_Y, WORLD_WIDTH, GROUND_Y - SEA_TOP_Y).fill(sea);
}

function drawSand(g: Graphics): void {
  g.rect(0, GROUND_Y, WORLD_WIDTH, WORLD_HEIGHT - GROUND_Y).fill('#f3d58c');
  g.rect(0, GROUND_Y, WORLD_WIDTH, 4).fill('#e4c070');
  for (let i = 0; i < SAND_DOT_COUNT; i++) {
    const x = Math.random() * WORLD_WIDTH;
    const y = GROUND_Y + 4 + Math.random() * (WORLD_HEIGHT - GROUND_Y - 6);
    g.circle(x, y, Math.random() * 1.6 + 0.4);
  }
  g.fill({ color: '#a06e28', alpha: 0.35 });
}

/** The net drawn around x = 0; the container moves with the sim's net. */
function drawNetShape(): Graphics {
  const g = new Graphics();
  const height = GROUND_Y - NET_TOP_Y;
  g.rect(-NET_HALF_WIDTH, NET_TOP_Y, NET_HALF_WIDTH * 2, height).fill('#ffffff');
  for (let y = NET_TOP_Y + 8; y < GROUND_Y; y += 22) {
    g.rect(-NET_HALF_WIDTH, y, NET_HALF_WIDTH * 2, Math.min(10, GROUND_Y - y));
  }
  g.fill('#e8463c');
  g.rect(-NET_HALF_WIDTH, NET_TOP_Y, NET_HALF_WIDTH * 2, height).stroke({
    color: '#7a4a20',
    width: 1.5,
  });
  blob(g, 0, NET_TOP_Y, 8, 8, '#ffd23f', '#7a4a20', 1.5);
  return g;
}

/** Beach court from the prototype: sky, sun, clouds, hills, sea, sand and the net. */
export function createCourtView(): CourtView {
  const root = new Container();
  const sky = new Graphics();
  drawSky(sky);
  const clouds: Cloud[] = Array.from({ length: CLOUD_COUNT }, (_, i) => {
    const view = drawCloud();
    view.position.set(i * 150 + Math.random() * 80, randomCloudY());
    view.scale.set(0.6 + Math.random() * 0.7);
    return { view, speed: 0.15 + Math.random() * 0.25 };
  });
  const hills = new Graphics();
  drawHillsAndSea(hills);
  const waves = new Graphics();
  const sand = new Graphics();
  drawSand(sand);
  const furrows = new Graphics();
  const net = drawNetShape();
  net.x = NET_CENTER_X;

  root.addChild(sky, ...clouds.map((c) => c.view), hills, waves, sand, furrows, net);

  let furrowNetX = NET_CENTER_X;

  return {
    root,
    tick: (tick) => {
      for (const cloud of clouds) {
        cloud.view.x += cloud.speed;
        if (cloud.view.x > WORLD_WIDTH + 80) cloud.view.position.set(-100, randomCloudY());
      }
      waves.clear();
      for (let row = 0; row < WAVE_ROWS; row++) {
        for (let x = 0; x <= WORLD_WIDTH; x += 8) {
          const y = 385 + row * 18 + Math.sin((x + tick * (1 + row * 0.5)) * 0.04) * 2;
          if (x === 0) waves.moveTo(x, y);
          else waves.lineTo(x, y);
        }
      }
      waves.stroke({ color: '#ffffff', alpha: 0.6, width: 2 });
    },
    drawNet: (netX) => {
      net.x = netX;
      if (netX === furrowNetX) return;
      furrowNetX = netX;
      furrows.clear();
      if (Math.abs(netX - NET_CENTER_X) <= 1) return;
      const from = Math.min(netX, NET_CENTER_X);
      const width = Math.abs(netX - NET_CENTER_X);
      for (let i = 0; i < 4; i++) furrows.rect(from, GROUND_Y + 8 + i * 12, width, 4);
      furrows.fill({ color: '#784b1e', alpha: 0.35 });
    },
    destroy: () => root.destroy({ children: true }),
  };
}
