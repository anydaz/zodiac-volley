import { Application, Graphics, Text, TextureStyle } from 'pixi.js';

import { fitLetterbox, LOGICAL_HEIGHT_PX, LOGICAL_WIDTH_PX } from '../lib/letterbox';

export type Renderer = {
  app: Application;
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
  });
  host.appendChild(app.canvas);

  // Placeholder scene until the real renderer (P2.3).
  const sand = new Graphics()
    .rect(0, GROUND_Y_PX, LOGICAL_WIDTH_PX, LOGICAL_HEIGHT_PX - GROUND_Y_PX)
    .fill('#e8cf8f');
  const label = new Text({
    text: 'Zodiac Volley · scaffold',
    style: { fill: '#ffffff', fontFamily: 'system-ui, sans-serif', fontSize: 28 },
  });
  label.anchor.set(0.5);
  label.position.set(LOGICAL_WIDTH_PX / 2, LOGICAL_HEIGHT_PX / 2 - 40);
  app.stage.addChild(sand, label);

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
    destroy: () => {
      window.removeEventListener('resize', fit);
      app.destroy(true, { children: true, texture: true });
    },
  };
}
