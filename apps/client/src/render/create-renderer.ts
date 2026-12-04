import { Application, Graphics, TextureStyle } from 'pixi.js';

import { fitLetterbox, LOGICAL_HEIGHT_PX, LOGICAL_WIDTH_PX } from '../lib/letterbox';

export type Renderer = {
  app: Application;
  /** Draws the stage. Called by the game loop after its ticks, so a frame never lags input. */
  render: () => void;
  destroy: () => void;
};

const GROUND_Y_PX = 440;

/** Creates the Pixi app at the logical resolution and keeps it letterboxed to the window. */
export async function createRenderer(host: HTMLElement): Promise<Renderer> {
  // Pixel art: never smooth textures when scaling.
  TextureStyle.defaultOptions.scaleMode = 'nearest';

  const app = new Application();
  await app.init({
    width: LOGICAL_WIDTH_PX,
    height: LOGICAL_HEIGHT_PX,
    background: '#7cc8f0',
    antialias: false,
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
    // The game loop renders after each batch of fixed ticks; Pixi's own ticker would render
    // on its own schedule, sometimes before the tick that the frame should show.
    autoStart: false,
  });
  host.appendChild(app.canvas);

  // Placeholder court until the real renderer (P2.3).
  const sand = new Graphics()
    .rect(0, GROUND_Y_PX, LOGICAL_WIDTH_PX, LOGICAL_HEIGHT_PX - GROUND_Y_PX)
    .fill('#e8cf8f');
  app.stage.addChild(sand);

  const fit = (): void => {
    const box = fitLetterbox(window.innerWidth, window.innerHeight);
    Object.assign(app.canvas.style, {
      width: `${box.widthPx}px`,
      height: `${box.heightPx}px`,
      left: `${box.leftPx}px`,
      top: `${box.topPx}px`,
    });
  };
  fit();
  window.addEventListener('resize', fit);

  return {
    app,
    render: () => app.render(),
    destroy: () => {
      window.removeEventListener('resize', fit);
      app.destroy(true, { children: true, texture: true });
    },
  };
}
