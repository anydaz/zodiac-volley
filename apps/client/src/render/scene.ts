import type { Container, Texture } from 'pixi.js';

import type { CourtArt } from '../assets/court-art';
import type { PixelFont } from '../assets/pixel-font';

import { createAnimalArt, type AnimalArt } from './animal-art';
import { createCourtView, type CourtView } from './court-view';
import { createLayers, type Layers } from './layers';

/** What stays on screen across menus and matches: the layers, the court, shared drawings. */
export type Scene = {
  readonly layers: Layers;
  readonly court: CourtView;
  readonly art: AnimalArt;
  /** The ball's spin frames (court art). */
  readonly ballFrames: readonly Texture[];
  /** Ground shadow sizes (court art), for `createShadow`. */
  readonly shadowFrames: readonly Texture[];
  /** The HUD pixel font. */
  readonly font: PixelFont;
  /** Visual ticks so far: 60 per second, also on menus and while paused. */
  readonly tick: number;
  /** One visual tick: clouds, waves and pulses move on. */
  advance: () => void;
  destroy: () => void;
};

export function createScene(stage: Container, courtArt: CourtArt, font: PixelFont): Scene {
  const layers = createLayers();
  const court = createCourtView(courtArt);
  const art = createAnimalArt();
  layers.court.addChild(court.root);
  stage.addChild(layers.root);
  let tick = 0;

  return {
    layers,
    court,
    art,
    ballFrames: courtArt.ball,
    shadowFrames: courtArt.shadows,
    font,
    get tick() {
      return tick;
    },
    advance: () => {
      tick += 1;
      court.tick(tick);
    },
    destroy: () => {
      layers.root.destroy({ children: true });
      art.destroy();
    },
  };
}
