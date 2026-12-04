import { describe, expect, it } from 'vitest';

import { fitLetterbox, MAX_BACKING_WIDTH_PX, renderResolution } from './letterbox';

describe('fitLetterbox', () => {
  it('fills a viewport with the exact game aspect ratio', () => {
    expect(fitLetterbox(1600, 1000)).toEqual({
      scale: 2,
      widthPx: 1600,
      heightPx: 1000,
      leftPx: 0,
      topPx: 0,
    });
  });

  it('adds bars left and right on a wide viewport', () => {
    const box = fitLetterbox(1920, 1000);
    expect(box.scale).toBe(2);
    expect(box.leftPx).toBe(160);
    expect(box.topPx).toBe(0);
  });

  it('adds bars top and bottom on a tall viewport', () => {
    const box = fitLetterbox(400, 1000);
    expect(box.scale).toBe(0.5);
    expect(box.heightPx).toBe(250);
    expect(box.topPx).toBe(375);
  });
});

describe('renderResolution', () => {
  it('draws at the shown size: CSS scale × device pixel ratio', () => {
    expect(renderResolution(1, 1.5)).toBe(1.5);
    expect(renderResolution(2, 1.5)).toBe(3);
  });

  it('caps the device pixel ratio at 2', () => {
    expect(renderResolution(3, 1)).toBe(2);
  });

  it('never renders wider than 4K', () => {
    expect(renderResolution(2, 4) * 800).toBe(MAX_BACKING_WIDTH_PX);
  });

  it('renders below 1 in a small window', () => {
    expect(renderResolution(1, 0.5)).toBe(0.5);
  });
});
