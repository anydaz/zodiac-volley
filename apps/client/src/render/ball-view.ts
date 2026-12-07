import { constants, type BallState } from '@zodiac/sim';
import { Graphics, Sprite, type Container, type Texture } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';
import { createShadow, placeShadow } from './shadow';
import { spinFrameIndex } from './sprite-animation';

const { BALL_RADIUS: R } = constants;

/** Spin per px/frame of horizontal speed, radians per frame. */
const SPIN_PER_SPEED = 0.04;
const TRAIL_LENGTH = 8;
const MARKER_COLOR = '#e3350d';

export type BallView = {
  /** Once per simulated frame: spin and the spike trail. */
  afterStep: (ball: BallState, isServing: boolean) => void;
  /** `floorY`: the floor under the ball, where its shadow falls. */
  draw: (ball: BallState, floorY: number) => void;
  /** Takes over another view's spin and trail, so a ball split off it looks just the same. */
  copyMotionFrom: (other: BallView) => void;
  hide: () => void;
  destroy: () => void;
  /** Current spin and trail, read by `copyMotionFrom`. */
  readonly motion: {
    readonly rotation: number;
    readonly trail: readonly { x: number; y: number }[];
  };
};

/** Snap to whole art px (2 world px) so the ball never lands between pixels. */
const snap = (worldPx: number): number => Math.round(worldPx / SPRITE_SCALE) * SPRITE_SCALE;

/** Art-pixel offsets of a disc of `radius` art px, centred on a pixel corner. */
function discCells(radius: number): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  const reach = Math.ceil(radius);
  for (let y = -reach; y < reach; y++) {
    for (let x = -reach; x < reach; x++) {
      if ((x + 0.5) ** 2 + (y + 0.5) ** 2 <= radius * radius) cells.push({ x, y });
    }
  }
  return cells;
}

/** Trail disc sizes in art px, one per trail point (older points are smaller). */
const TRAIL_DISCS = Array.from({ length: TRAIL_LENGTH }, (_, i) =>
  discCells((R / SPRITE_SCALE) * (0.5 + i / 16)),
);

/** The off-screen marker: a pixel triangle pointing up, tip at y 4. */
function drawMarker(): Graphics {
  const marker = new Graphics();
  for (let row = 0; row < 7; row++) {
    const half = Math.round(row * 0.75) + 1;
    marker.rect(
      -half * SPRITE_SCALE,
      4 + row * SPRITE_SCALE,
      half * 2 * SPRITE_SCALE,
      SPRITE_SCALE,
    );
  }
  return marker.fill(MARKER_COLOR);
}

/**
 * The jade-and-gold ball as pixel art (court art `ball`): it spins by swapping between 12
 * pre-drawn frames, so its pixels stay on the art grid. Trail and marker are pixel shapes too.
 */
export function createBallView(
  layer: Container,
  frames: readonly Texture[],
  shadowFrames: readonly Texture[],
): BallView {
  const shadow = createShadow(shadowFrames);
  const trail = new Graphics();
  const ball = new Sprite(frames[0]);
  ball.anchor.set(0.5);
  ball.scale.set(SPRITE_SCALE);
  ball.roundPixels = true;
  // Shown instead of the ball while it's above the top of the screen.
  const marker = drawMarker();
  layer.addChild(shadow.view, trail, ball, marker);

  const trailPoints: { x: number; y: number }[] = [];
  let rotation = 0;
  const parts = [shadow.view, trail, ball, marker];

  return {
    get motion() {
      return { rotation, trail: trailPoints };
    },
    copyMotionFrom: (other) => {
      rotation = other.motion.rotation;
      trailPoints.splice(0, trailPoints.length, ...other.motion.trail.map((p) => ({ ...p })));
    },
    hide: () => {
      for (const part of parts) part.visible = false;
    },
    afterStep: (b, isServing) => {
      rotation += b.vx * SPIN_PER_SPEED;
      if (isServing) trailPoints.length = 0;
      else if (b.isPowered) {
        trailPoints.push({ x: b.x, y: b.y });
        if (trailPoints.length > TRAIL_LENGTH) trailPoints.shift();
      } else trailPoints.shift();
    },
    draw: (b, floorY) => {
      trail.visible = true;
      shadow.view.visible = b.y > -R;
      placeShadow(shadow, b.x, floorY - b.y, R, floorY);

      trail.clear();
      trailPoints.forEach((p, i) => {
        const x = snap(p.x);
        const y = snap(p.y);
        for (const c of TRAIL_DISCS[i] ?? []) {
          trail.rect(x + c.x * SPRITE_SCALE, y + c.y * SPRITE_SCALE, SPRITE_SCALE, SPRITE_SCALE);
        }
        trail.fill({ color: (0xff << 16) | ((120 + i * 10) << 8) | 60, alpha: (i + 1) / 18 });
      });

      const isAbove = b.y < -R;
      marker.visible = isAbove;
      ball.visible = !isAbove;
      marker.x = snap(b.x);
      ball.position.set(snap(b.x), snap(b.y));
      const frame = frames[spinFrameIndex(rotation, frames.length)];
      if (frame && ball.texture !== frame) ball.texture = frame;
    },
    destroy: () => {
      for (const part of parts) part.destroy();
    },
  };
}
