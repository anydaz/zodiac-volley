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
