import { Application, TextureStyle } from 'pixi.js';

import {
  fitLetterbox,
  LOGICAL_HEIGHT_PX,
  LOGICAL_WIDTH_PX,
  renderResolution,
} from '../lib/letterbox';

export type Renderer = {
  app: Application;
  /** Draws the stage. Called by the game loop after its ticks, so a frame never lags input. */
  render: () => void;
  destroy: () => void;
};

/**
 * Creates the Pixi app: an 800×500 logical stage, letterboxed into the window and rendered at
 * the size it is shown (× device pixel ratio, capped), refitted on resize and zoom.
 */
export async function createRenderer(host: HTMLElement): Promise<Renderer> {
  // Pixel art: never smooth textures when scaling.
  TextureStyle.defaultOptions.scaleMode = 'nearest';

  const app = new Application();
  await app.init({
    width: LOGICAL_WIDTH_PX,
    height: LOGICAL_HEIGHT_PX,
    background: '#7cc8f0',
    // Smooth edges for the vector placeholders; sprite textures stay crisp (nearest above).
    antialias: true,
    resolution: renderResolution(window.devicePixelRatio, 1),
    autoDensity: true,
    // The game loop renders after each batch of fixed ticks; Pixi's own ticker would render
    // on its own schedule, sometimes before the tick that the frame should show.
    autoStart: false,
  });
  host.appendChild(app.canvas);

  const fit = (): void => {
    const box = fitLetterbox(window.innerWidth, window.innerHeight);
    const resolution = renderResolution(window.devicePixelRatio, box.scale);
    if (app.renderer.resolution !== resolution) {
      app.renderer.resize(LOGICAL_WIDTH_PX, LOGICAL_HEIGHT_PX, resolution);
    }
    // After resize: autoDensity resets the CSS size to the logical size.
    Object.assign(app.canvas.style, {
      width: `${box.widthPx}px`,
      height: `${box.heightPx}px`,
      left: `${box.leftPx}px`,
      top: `${box.topPx}px`,
    });
  };
  fit();
  window.addEventListener('resize', fit);

  // Moving the window to another screen or zooming changes the pixel ratio without always
  // firing `resize`; a media query on the current ratio notices.
  let dprQuery: MediaQueryList | null = null;
  const watchPixelRatio = (): void => {
    dprQuery?.removeEventListener('change', onPixelRatioChange);
    dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprQuery.addEventListener('change', onPixelRatioChange);
  };
  function onPixelRatioChange(): void {
    fit();
    watchPixelRatio();
  }
  watchPixelRatio();

  return {
    app,
    render: () => app.render(),
    destroy: () => {
      window.removeEventListener('resize', fit);
      dprQuery?.removeEventListener('change', onPixelRatioChange);
      app.destroy(true, { children: true, texture: true });
    },
  };
}
