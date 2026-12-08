import { fenceBoxOn, secToFrames, showFenceOn, skillOf, type SimState } from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';

// A show-jumping fence in chunky pixels (one art px = SPRITE_SCALE world px), drawn in code.
const OUTLINE = '#2b1d14';
const STAND_WHITE = '#f4f0e8';
const STAND_BLUE = '#3a6ea5';
const POLE_RED = '#d8453b';
const POLE_WHITE = '#fbf7ef';
const FOOT_COLOR = '#7a5634';
/** Art px per stripe on the stands and poles. */
const STRIPE_PX = 3;
/** Stand and pole thickness, art px. */
const STAND_PX = 3;
const POLE_PX = 2;
/** Poles across the stands, from the top one down, as a share of the height. */
const POLE_HEIGHTS = [1, 0.62, 0.3] as const;
/** The fence drops in from this far above (world px) over the first frames, then thuds. */
const DROP_FROM_PX = 140;
const DROP_FRAMES = 6;
/** A bonk wobbles the poles: frames, and the biggest tilt (radians, visual only). */
const WOBBLE_FRAMES = 18;
const WOBBLE_TILT = 0.08;

export type FenceView = {
  /** A player or the ball bumped into the fence: it wobbles. */
  bonk: () => void;
  /** Once per simulated frame: wobble age. */
  afterStep: () => void;
  draw: (state: SimState) => void;
  destroy: () => void;
};

const px = (artPx: number): number => artPx * SPRITE_SCALE;
const snap = (worldPx: number): number => Math.round(worldPx / SPRITE_SCALE) * SPRITE_SCALE;

/**
 * Draws the Horse's fence wherever the sim says it stands (on either court), dropping in from
 * above when it lands and wobbling after a bonk. Hidden while no fence is up.
 */
export function createFenceView(layer: Container): FenceView {
  const root = new Container();
  root.visible = false;
  // Behind the players: they run up to it and jump over it.
  layer.addChildAt(root, 0);
  const stands = new Graphics();
  const poles = new Graphics();
  root.addChild(poles, stands);
  let drawnKey = '';
  let wobbleFrames = 0;

  const redraw = (halfWidth: number, height: number): void => {
    const standW = px(STAND_PX);
    const poleH = px(POLE_PX);
    const stripe = px(STRIPE_PX);
    stands.clear();
    poles.clear();
    // Poles: pivot at the fence's base centre, so a wobble rocks them.
    for (const share of POLE_HEIGHTS) {
      const y = -snap(height * share);
      poles.rect(-halfWidth - px(1), y - px(1), halfWidth * 2 + px(2), poleH + px(2)).fill(OUTLINE);
      for (let x = -halfWidth, i = 0; x < halfWidth; x += stripe, i++) {
        const w = Math.min(stripe, halfWidth - x);
        poles.rect(x, y, w, poleH).fill(i % 2 === 0 ? POLE_RED : POLE_WHITE);
      }
    }
    // Wing stands: striped posts a little taller than the top pole, on wide feet.
    const standTop = -snap(height) - px(4);
    for (const dir of [-1, 1] as const) {
      const x = dir * halfWidth - standW / 2;
      stands.rect(x - px(1), standTop - px(1), standW + px(2), -standTop + px(1)).fill(OUTLINE);
      for (let y = standTop, i = 0; y < 0; y += stripe, i++) {
        stands
          .rect(x, y, standW, Math.min(stripe, -y))
          .fill(i % 2 === 0 ? STAND_WHITE : STAND_BLUE);
      }
      stands.rect(x - px(2), -px(2), standW + px(4), px(2)).fill(FOOT_COLOR);
    }
  };

  return {
    bonk: () => {
      wobbleFrames = WOBBLE_FRAMES;
    },
    afterStep: () => {
      if (wobbleFrames > 0) wobbleFrames -= 1;
    },
    draw: (state) => {
      const box = fenceBoxOn(state, 0) ?? fenceBoxOn(state, 1);
      const fence = showFenceOn(state, 0) ?? showFenceOn(state, 1);
      root.visible = box !== null && fence !== undefined;
      if (!box || !fence) return;
      const height = box.floorY - box.topY;
      const key = `${box.halfWidth}:${height}`;
      if (key !== drawnKey) {
        drawnKey = key;
        redraw(snap(box.halfWidth), height);
      }
      // From the sim's own clock, so rollbacks and replays draw the same drop.
      const spec = skillOf(state.players[fence.owner]);
      const totalFrames = 'durationSec' in spec ? secToFrames(spec.durationSec) : fence.framesLeft;
      const elapsed = totalFrames - fence.framesLeft;
      const drop = elapsed < DROP_FRAMES ? DROP_FROM_PX * (1 - elapsed / DROP_FRAMES) : 0;
      root.position.set(snap(box.x), snap(box.floorY - drop));
      // Visual-only wobble: a quick decaying rock of the poles.
      const t = wobbleFrames / WOBBLE_FRAMES;
      poles.rotation = Math.sin(wobbleFrames * 1.3) * WOBBLE_TILT * t;
      stands.rotation = poles.rotation * 0.3;
    },
    destroy: () => root.destroy({ children: true }),
  };
}
