import {
  constants,
  decoyBallsOf,
  floorYAt,
  floorYOf,
  hitboxRadius,
  mudOn,
  type Side,
  type SimEvent,
  type SimState,
} from '@zodiac/sim';

import { createBallView } from './ball-view';
import { createFenceView } from './fence-view';
import { createMudView } from './mud-view';
import { createNestView } from './nest-view';
import { createTowerView } from './tower-view';
import { showEventVisuals, showGoodBoy } from './event-visuals';
import { createHudView } from './hud-view';
import type { MatchText } from './match-text';
import { createPlayerView, type SpriteChoice } from './player-view';
import type { Scene } from './scene';
import { createVfx } from './vfx';

/** While Moon Leap lasts, the Rabbit leaves a sparkle every this many frames. */
const MOON_TRAIL_EVERY_FRAMES = 3;
/** A player running through a Pig's mud kicks up a splat every this many frames. */
const MUD_STEP_EVERY_FRAMES = 10;
/** Events after which a Dog's spit no longer counts as scoring on its own. */
const ENDS_SPIT_FLIGHT: ReadonlySet<SimEvent['type']> = new Set([
  'bump',
  'spike',
  'deflect',
  'fetchCatch',
  'roundStart',
]);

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
  // A Monkey's Hair Clone tower, drawn behind the players.
  const towers = initial.players
    .filter((p) => p.character === 'monkey')
    .map((p) => createTowerView(scene, layers.players, p.side, spriteFor));
  // A Horse's Show Jump fence, drawn behind the players.
  const fence = createFenceView(layers.players);
  // A Pig's mud on the sand, behind everything on the players' layer.
  const mud = createMudView(layers.players);
  // A perched Rooster's nest on the net top, behind the players.
  const nest = createNestView(layers.players);
  const lastX = initial.players.map((p) => p.x);
  const ball = createBallView(layers.ball, scene.ballFrames, scene.shadowFrames);
  // A Rat's fake ball, one per Rat (by owner), drawn exactly like the real one.
  const decoys = ([0, 1] as const).map(() =>
    createBallView(layers.ball, scene.ballFrames, scene.shadowFrames),
  );
  decoys.forEach((d) => d.hide());
  const decoyOf = (state: SimState, owner: Side) =>
    decoyBallsOf(state).find((d) => d.owner === owner) ?? null;
  const hadDecoy = [false, false];
  const vfx = createVfx(layers, scene.font);
  const hud = createHudView(layers.hud, scene.font, initial, text, spriteFor);
  // The Dog whose spit is flying untouched: if it scores, it's a good boy.
  let spitBy: Side | null = null;

  return {
    showEvent: (event, state) => {
      if (event.type === 'fenceBonk') fence.bonk();
      showEventVisuals(event, state, vfx, text);
      if (event.type === 'fetchSpit') {
        spitBy = event.side;
      } else if (event.type === 'point') {
        if (event.scorer === spitBy) showGoodBoy(state, spitBy, vfx, text);
        spitBy = null;
      } else if (ENDS_SPIT_FLIGHT.has(event.type)) {
        spitBy = null;
      }
    },
    afterStep: (state) => {
      ball.afterStep(state.ball, state.phase.kind === 'serve');
      decoys.forEach((view, owner) => {
        const fake = decoyOf(state, owner as Side);
        // A fresh split starts with the real ball's spin and trail: no tell.
        if (fake && !hadDecoy[owner]) view.copyMotionFrom(ball);
        hadDecoy[owner] = fake !== null;
        if (fake) view.afterStep(fake, false);
      });
      if (state.frame % MOON_TRAIL_EVERY_FRAMES === 0) {
        for (const effect of state.effects) {
          if (effect.kind !== 'moonLeap') continue;
          const p = state.players[effect.owner];
          vfx.moonTrail(p.x, p.y - hitboxRadius(p.character));
        }
      }
      if (state.phase.kind === 'play') {
        for (const effect of state.effects) {
          if (effect.kind === 'roarWave') vfx.roarRipple(effect.x, floorYAt(state, effect.x));
        }
      }
      for (const p of state.players) {
        const isStepping = Math.abs(p.x - (lastX[p.side] ?? p.x)) > 0.5 && !p.isAirborne;
        lastX[p.side] = p.x;
        if (isStepping && mudOn(state, p.side) && state.frame % MUD_STEP_EVERY_FRAMES === 0) {
          vfx.mudSplat(p.x, floorYOf(state, p.side));
        }
      }
      mud.afterStep(state);
      fence.afterStep();
      vfx.afterStep(state);
    },
    draw: (state) => {
      const riseOf = (side: Side): number => constants.GROUND_Y - floorYOf(state, side);
      scene.court.drawNet(state.net.x, [riseOf(0), riseOf(1)]);
      mud.draw(state);
      nest.draw(state);
      fence.draw(state);
      for (const tower of towers) tower.draw(state, scene.tick);
      for (const player of players) player.draw(state, scene.tick);
      ball.draw(state.ball, floorYAt(state, state.ball.x));
      decoys.forEach((view, owner) => {
        const fake = decoyOf(state, owner as Side);
        if (fake) view.draw(fake, floorYAt(state, fake.x));
        else view.hide();
      });
      vfx.draw(state);
      hud.draw(state, scene.tick);
    },
    destroy: () => {
      for (const player of players) player.destroy();
      for (const tower of towers) tower.destroy();
      fence.destroy();
      mud.destroy();
      nest.destroy();
      ball.destroy();
      for (const view of decoys) view.destroy();
      vfx.destroy();
      hud.destroy();
      scene.court.drawNet(initial.net.x);
    },
  };
}
