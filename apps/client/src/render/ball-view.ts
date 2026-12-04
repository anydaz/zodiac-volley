import { constants, type BallState } from '@zodiac/sim';
import { Container, Graphics } from 'pixi.js';

import { blob } from './shapes';
import { createShadow, placeShadow } from './shadow';

const { BALL_RADIUS: R, GROUND_Y } = constants;

/** Spin per px/frame of horizontal speed, radians per frame. */
const SPIN_PER_SPEED = 0.04;
const TRAIL_LENGTH = 8;

export type BallView = {
  /** Once per simulated frame: spin and the spike trail. */
  afterStep: (ball: BallState, isServing: boolean) => void;
  draw: (ball: BallState) => void;
  destroy: () => void;
};

/** The jade-and-gold ball: drawn once, then only moved and rotated. */
function drawBall(): Container {
  const ball = new Container();
  const base = new Graphics().circle(0, 0, R).fill('#fbf6e6');
  const halves = new Graphics()
    .ellipse(-R * 0.55, 0, R * 0.55, R)
    .fill('#2fa37a')
    .ellipse(R * 0.55, 0, R * 0.55, R)
    .fill('#e8b13a');
  const clip = new Graphics().circle(0, 0, R - 1).fill('#ffffff');
  halves.mask = clip;
  const rim = new Graphics();
  rim.circle(0, 0, R).stroke({ color: '#2b2b4a', width: 2.5 });
  blob(rim, -7, -10, 4, 2.5, null);
  rim.fill({ color: '#ffffff', alpha: 0.6 });
  ball.addChild(base, halves, clip, rim);
  return ball;
}

export function createBallView(layer: Container): BallView {
  const shadow = createShadow();
  const trail = new Graphics();
  const ball = drawBall();
  // Shown instead of the ball while it's above the top of the screen.
  const marker = new Graphics().poly([0, 4, -9, 18, 9, 18]).fill('#e3350d');
  layer.addChild(shadow, trail, ball, marker);

  const trailPoints: { x: number; y: number }[] = [];
  let rotation = 0;

  return {
    afterStep: (b, isServing) => {
      rotation += b.vx * SPIN_PER_SPEED;
      if (isServing) trailPoints.length = 0;
      else if (b.isPowered) {
        trailPoints.push({ x: b.x, y: b.y });
        if (trailPoints.length > TRAIL_LENGTH) trailPoints.shift();
      } else trailPoints.shift();
    },
    draw: (b) => {
      shadow.visible = b.y > -R;
      placeShadow(shadow, b.x, GROUND_Y - b.y, R);

      trail.clear();
      trailPoints.forEach((p, i) => {
        trail
          .circle(p.x, p.y, R * (0.5 + i / 16))
          .fill({ color: (0xff << 16) | ((120 + i * 10) << 8) | 60, alpha: (i + 1) / 18 });
      });

      const isAbove = b.y < -R;
      marker.visible = isAbove;
      ball.visible = !isAbove;
      marker.x = b.x;
      ball.position.set(b.x, b.y);
      ball.rotation = rotation;
    },
    destroy: () => {
      for (const child of [shadow, trail, ball, marker]) child.destroy({ children: true });
    },
  };
}
