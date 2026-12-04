import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';

import { parseAsepriteSheet, type AsepriteSheet } from './aseprite';

export type LoadedSheet = {
  readonly sheet: AsepriteSheet;
  /** One texture per frame, in Aseprite frame order. */
  readonly frames: readonly Texture[];
  /** Frame textures by export key (`<file>_<frame>`). */
  readonly byKey: Readonly<Record<string, Texture>>;
};

/** Loads an Aseprite export (PNG + validated json-hash data) into one texture per frame. */
export async function loadSheet(
  data: unknown,
  imageUrl: string,
  source: string,
): Promise<LoadedSheet> {
  const sheet = parseAsepriteSheet(data, source);
  const texture = await Assets.load<Texture>(imageUrl);
  const spritesheetData: SpritesheetData = {
    frames: Object.fromEntries(
      sheet.frames.map((f) => [
        f.key,
        {
          frame: f.frame,
          sourceSize: { w: f.frame.w, h: f.frame.h },
          spriteSourceSize: { x: 0, y: 0, w: f.frame.w, h: f.frame.h },
        },
      ]),
    ),
    meta: { scale: 1 },
  };
  const spritesheet = new Spritesheet(texture, spritesheetData);
  await spritesheet.parse();
  const frames = sheet.frames.map((f) => {
    const frame = spritesheet.textures[f.key];
    if (!frame) throw new Error(`${source}: missing texture for frame ${f.key}`);
    return frame;
  });
  return { sheet, frames, byKey: spritesheet.textures };
}
