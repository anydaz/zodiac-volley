import type { Texture } from 'pixi.js';

import ballData from './court/ball.json';
import ballImageUrl from './court/ball.png';
import backdropData from './court/backdrop.json';
import backdropImageUrl from './court/backdrop.png';
import cloudsData from './court/clouds.json';
import cloudsImageUrl from './court/clouds.png';
import foamData from './court/foam.json';
import foamImageUrl from './court/foam.png';
import netData from './court/net.json';
import netImageUrl from './court/net.png';
import shadowData from './court/shadow.json';
import shadowImageUrl from './court/shadow.png';
import { loadSheet } from './load-sheet';

// Court exports come from tools/aseprite/draw-court.sh / export-court.sh; never edit by hand.

/** Textures of the beach court, at art scale (1 art px = 2 world px). */
export type CourtArt = {
  /** Sky, sun, hills, sea and sand: the whole 400×250 backdrop. */
  readonly backdrop: Texture;
  /** Cloud shapes, big to small. */
  readonly clouds: readonly Texture[];
  /** One tileable wave line. */
  readonly foam: Texture;
  /** The pole, anchored at its bottom centre. */
  readonly net: Texture;
  /** The ball spun in 12 even steps of a full turn (30° each), clockwise. */
  readonly ball: readonly Texture[];
  /** Ground shadows, 4 to 44 art px wide in 2 px steps. */
  readonly shadows: readonly Texture[];
};

const first = (frames: readonly Texture[], source: string): Texture => {
  const frame = frames[0];
  if (!frame) throw new Error(`${source}: no frames`);
  return frame;
};

export async function loadCourtArt(): Promise<CourtArt> {
  const [backdrop, clouds, foam, net, ball, shadows] = await Promise.all([
    loadSheet(backdropData as unknown, backdropImageUrl, 'court/backdrop.json'),
    loadSheet(cloudsData as unknown, cloudsImageUrl, 'court/clouds.json'),
    loadSheet(foamData as unknown, foamImageUrl, 'court/foam.json'),
    loadSheet(netData as unknown, netImageUrl, 'court/net.json'),
    loadSheet(ballData as unknown, ballImageUrl, 'court/ball.json'),
    loadSheet(shadowData as unknown, shadowImageUrl, 'court/shadow.json'),
  ]);
  return {
    backdrop: first(backdrop.frames, 'backdrop'),
    clouds: clouds.frames,
    foam: first(foam.frames, 'foam'),
    net: first(net.frames, 'net'),
    ball: ball.frames,
    shadows: shadows.frames,
  };
}
