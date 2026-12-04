/** Logical game resolution; everything in the world is laid out in these units. */
export const LOGICAL_WIDTH_PX = 800;
export const LOGICAL_HEIGHT_PX = 500;

export type Letterbox = {
  /** CSS pixels per logical pixel. */
  scale: number;
  /** Canvas size and position in CSS pixels, centred in the viewport. */
  widthPx: number;
  heightPx: number;
  leftPx: number;
  topPx: number;
};

/** Fits the logical 800×500 stage inside a viewport, keeping aspect ratio (bars on the long side). */
export function fitLetterbox(viewportWidthPx: number, viewportHeightPx: number): Letterbox {
  const scale = Math.min(viewportWidthPx / LOGICAL_WIDTH_PX, viewportHeightPx / LOGICAL_HEIGHT_PX);
  const widthPx = Math.floor(LOGICAL_WIDTH_PX * scale);
  const heightPx = Math.floor(LOGICAL_HEIGHT_PX * scale);
  return {
    scale,
    widthPx,
    heightPx,
    leftPx: Math.floor((viewportWidthPx - widthPx) / 2),
    topPx: Math.floor((viewportHeightPx - heightPx) / 2),
  };
}

/** Sharper than 2 device px per CSS px costs fill rate for no visible gain (frontend.md). */
export const MAX_DEVICE_PIXEL_RATIO = 2;
/** Widest canvas backing store we render (4K), in device px. */
export const MAX_BACKING_WIDTH_PX = 3840;

/**
 * Renderer resolution (device px per logical px) for a letterboxed canvas: draws at the size
 * the canvas is shown, so a scaled-up game stays sharp instead of being stretched.
 */
export function renderResolution(devicePixelRatio: number, cssScale: number): number {
  const resolution = Math.min(devicePixelRatio, MAX_DEVICE_PIXEL_RATIO) * cssScale;
  return Math.max(0.1, Math.min(resolution, MAX_BACKING_WIDTH_PX / LOGICAL_WIDTH_PX));
}
