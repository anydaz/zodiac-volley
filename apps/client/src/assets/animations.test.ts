import { describe, expect, it } from 'vitest';

import spec from '../../../../tools/aseprite/spec.json';
import { ANIMATIONS, SPRITE_ANCHOR, SPRITE_FRAME_PX, SPRITE_SCALE } from './animations';

describe('animation list', () => {
  it('matches the tags in the Aseprite art spec, in order', () => {
    expect(
      ANIMATIONS.map((a) => ({ name: a.name, loop: a.loop, optional: 'fallback' in a })),
    ).toEqual(
      spec.tags.map((t) => ({
        name: t.name,
        loop: t.loop,
        optional: 'optional' in t && t.optional,
      })),
    );
  });

  it('uses the frame size, anchor and scale from the art spec', () => {
    expect(SPRITE_FRAME_PX).toBe(spec.frame.width);
    expect(SPRITE_FRAME_PX).toBe(spec.frame.height);
    expect(SPRITE_ANCHOR).toEqual({
      x: spec.anchor.x / spec.frame.width,
      y: spec.anchor.y / spec.frame.height,
    });
    expect(SPRITE_SCALE).toBe(spec.scale);
  });
});
