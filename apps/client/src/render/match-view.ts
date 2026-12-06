import { hitboxRadius, ownerMotionOf, type SimEvent, type SimState } from '@zodiac/sim';

import { createBallView } from './ball-view';
import { showEventVisuals } from './event-visuals';
import { createHudView } from './hud-view';
import type { MatchText } from './match-text';
import { createPlayerView, type SpriteChoice } from './player-view';
import type { Scene } from './scene';
import { createVfx } from './vfx';

/** While Moon Leap lasts, the Rabbit leaves a sparkle every this many frames. */
const MOON_TRAIL_EVERY_FRAMES = 3;

export type MatchView = {
  /** Effects for one sim event, already de-duplicated by the presenter (P2.4). */
  showEvent: (event: SimEvent, state: SimState) => void;
  /** After each simulated frame: trails, particles, popups and shake age. */
  afterStep: (state: SimState) => void;
  /** Every animation frame: puts everything where the latest state says. Read-only. */
  draw: (state: SimState) => void;
  destroy: () => void;
};

/** Everything drawn during a match, built once per match on top of the scene's court. */
export function createMatchView(
  scene: Scene,
  initial: SimState,
  text: MatchText,
  spriteFor: SpriteChoice,
): MatchView {
  const { layers } = scene;
  const players = initial.players.map((p) =>
    createPlayerView(scene, layers.players, p, text, spriteFor),
  );
  const ball = createBallView(layers.ball, scene.ballFrames, scene.shadowFrames);
  const vfx = createVfx(layers, scene.font);
  const hud = createHudView(layers.hud, scene.font, initial, text, spriteFor);

  return {
    showEvent: (event, state) => showEventVisuals(event, state, vfx, text),
    afterStep: (state) => {
      ball.afterStep(state.ball, state.phase.kind === 'serve');
      if (state.frame % MOON_TRAIL_EVERY_FRAMES === 0) {
        for (const effect of state.effects) {
          if (effect.kind !== 'moonLeap') continue;
          const p = state.players[effect.owner];
          vfx.moonTrail(p.x, p.y - hitboxRadius(p.character));
        }
      }
      for (const p of state.players) {
        const dash = p.stoneFrames > 0 ? null : ownerMotionOf(state, p.side);
        if (dash) vfx.dashFlame(p.x, p.y - hitboxRadius(p.character), dash.vx, dash.vy);
      }
      vfx.afterStep(state);
    },
    draw: (state) => {
      scene.court.drawNet(state.net.x);
      for (const player of players) player.draw(state, scene.tick);
      ball.draw(state.ball);
      vfx.draw(state);
      hud.draw(state, scene.tick);
    },
    destroy: () => {
      for (const player of players) player.destroy();
      ball.destroy();
      vfx.destroy();
      hud.destroy();
      scene.court.drawNet(initial.net.x);
    },
  };
}
