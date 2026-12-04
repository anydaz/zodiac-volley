import type { Graphics, GraphicsContext } from 'pixi.js';

type Canvas = Graphics | GraphicsContext;

const ELLIPSE_SEGMENTS = 28;

/** Adds an ellipse rotated by `rotation` radians (Pixi's own ellipse can't rotate). */
export function rotatedEllipse(
  g: Canvas,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation: number,
): void {
  if (rotation === 0) {
    g.ellipse(x, y, rx, ry);
    return;
  }
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const points: number[] = [];
  for (let i = 0; i < ELLIPSE_SEGMENTS; i++) {
    const a = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
    const ex = Math.cos(a) * rx;
    const ey = Math.sin(a) * ry;
    points.push(x + ex * cos - ey * sin, y + ex * sin + ey * cos);
  }
  g.poly(points);
}

/** Filled ellipse with an optional outline, like the prototype's `ellipse()` helper. */
export function blob(
  g: Canvas,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | null,
  outline: string | null = null,
  outlineWidth = 2,
  rotation = 0,
): void {
  rotatedEllipse(g, x, y, rx, ry, rotation);
  if (fill) g.fill(fill);
  if (outline) g.stroke({ color: outline, width: outlineWidth, join: 'round' });
}

/** A quadratic curve drawn as a thick coloured line with a darker outline (horns, tails). */
export function outlinedCurve(
  g: Canvas,
  from: readonly [number, number],
  control: readonly [number, number],
  to: readonly [number, number],
  color: string,
  outline: string,
  width: number,
): void {
  for (const [strokeColor, strokeWidth] of [
    [outline, width + 3.5],
    [color, width],
  ] as const) {
    g.moveTo(from[0], from[1])
      .quadraticCurveTo(control[0], control[1], to[0], to[1])
      .stroke({ color: strokeColor, width: strokeWidth, cap: 'round', join: 'round' });
  }
}

/** Filled triangle (dragon spines), optionally outlined. */
export function triangle(
  g: Canvas,
  points: readonly (readonly [number, number])[],
  fill: string,
  outline: string | null = null,
): void {
  g.poly(points.flat());
  g.fill(fill);
  if (outline) g.stroke({ color: outline, width: 1.5, join: 'round' });
}
