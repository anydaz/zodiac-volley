import { constants, hitboxCentreAboveFeet, hitboxRadius, type SimState } from '@zodiac/sim';
import { Graphics, type Container } from 'pixi.js';

const { BALL_RADIUS, GROUND_Y, WORLD_WIDTH } = constants;
const COLOR = '#ff00ff';

export type DebugOverlay = {
  /** Clears the overlay when there's no match. */
  draw: (state: SimState | null) => void;
  destroy: () => void;
};

/**
 * Dev builds only (P2.10): the Sprite Lab's hitbox overlay during real matches. Player
 * hitboxes (dropping to half height while diving), feet anchors, the ball and the ground line.
 */
export function createDebugOverlay(layer: Container): DebugOverlay {
  const g = new Graphics();
  layer.addChild(g);
  return {
    draw: (state) => {
      g.clear();
      if (!state) return;
      g.moveTo(0, GROUND_Y + 0.5)
        .lineTo(WORLD_WIDTH, GROUND_Y + 0.5)
        .stroke({ color: COLOR, width: 1, alpha: 0.5 });
      for (const p of state.players) {
        const centreY = p.y - hitboxCentreAboveFeet(p.character, p.dive !== null);
        g.circle(p.x, centreY, hitboxRadius(p.character)).stroke({
          color: COLOR,
          width: 1.5,
          alpha: 0.9,
        });
        g.moveTo(p.x - 4, p.y)
          .lineTo(p.x + 4, p.y)
          .moveTo(p.x, p.y - 4)
          .lineTo(p.x, p.y + 4)
          .stroke({ color: COLOR, width: 1.5 });
      }
      g.circle(state.ball.x, state.ball.y, BALL_RADIUS).stroke({
        color: COLOR,
        width: 1.5,
        alpha: 0.9,
      });
    },
    destroy: () => g.destroy(),
  };
}
