import type { CharacterId } from '@zodiac/sim';
import { GraphicsContext } from 'pixi.js';

import { CHARACTER_ART, STONE_PALETTE, type AnimalPalette } from '../assets/character-art';
import { blob, outlinedCurve, triangle } from './shapes';

// Placeholder animals ported from the prototype: one shared chibi template plus a few
// features per animal. Drawn facing right with the feet at (0, 0), about 36 px "radius";
// views scale them to the hitbox. Replaced by sprites as Phase A art lands (P2.10).

/** Hitbox radius the template is drawn for. */
export const TEMPLATE_RADIUS = 36;

type Features = {
  readonly tail: (g: GraphicsContext, c: AnimalPalette) => void;
  readonly back: (g: GraphicsContext, c: AnimalPalette) => void;
  readonly front: (g: GraphicsContext, c: AnimalPalette, variant: number) => void;
  readonly eyes: 'round' | 'slit';
  readonly cheeks: boolean;
  /** Looks that alternate over time (the snake's tongue), as a function of the visual tick. */
  readonly variantAt?: (tick: number) => number;
};

const FEATURES: Readonly<Record<CharacterId, Features>> = {
  ox: {
    tail: (g, c) => {
      g.moveTo(-20, -26).lineTo(-36, -12).stroke({ color: c.dark, width: 3, cap: 'round' });
      blob(g, -37, -10, 4, 6, c.dark);
    },
    back: (g, c) => {
      outlinedCurve(g, [-2, -78], [-16, -90], [-8, -102], c.accent, c.dark, 6);
      blob(g, -17, -68, 9, 4, c.body, c.dark, 2, -0.4);
    },
    front: (g, c) => {
      outlinedCurve(g, [14, -80], [20, -98], [32, -100], c.accent, c.dark, 6);
      blob(g, 24, -54, 12, 9, c.cheek, c.dark);
      blob(g, 20, -55, 1.8, 2.4, c.dark);
      blob(g, 28, -55, 1.8, 2.4, c.dark);
    },
    eyes: 'round',
    cheeks: false,
  },
  snake: {
    tail: (g, c) => {
      outlinedCurve(g, [-16, -12], [-50, 0], [-44, -30], c.body, c.dark, 10);
      blob(g, -44, -32, 3, 3, c.body);
    },
    back: () => undefined,
    front: (g, c, variant) => {
      const flick = variant === 1 ? 6 : 0;
      g.moveTo(29, -56)
        .lineTo(37 + flick, -56)
        .lineTo(41 + flick, -59)
        .moveTo(37 + flick, -56)
        .lineTo(41 + flick, -53)
        .stroke({ color: c.accent, width: 2, cap: 'round', join: 'round' });
      blob(g, -12, -40, 4, 3, c.cheek);
      blob(g, -16, -26, 3.5, 3, c.cheek);
      blob(g, -6, -12, 3, 2.5, c.cheek);
      blob(g, -10, -76, 4, 3, c.cheek);
    },
    eyes: 'slit',
    cheeks: false,
    // The tongue flicks out about twice a second.
    variantAt: (tick) => (Math.sin(tick * 0.3) > 0 ? 1 : 0),
  },
  rabbit: {
    tail: (g, c) => blob(g, -22, -20, 8, 8, c.belly, c.dark),
    back: (g, c) => {
      blob(g, -6, -98, 7, 24, c.body, c.dark, 2, -0.3);
      blob(g, -6, -97, 3.5, 16, c.accent, null, 0, -0.3);
    },
    front: (g, c) => {
      blob(g, 14, -100, 7, 25, c.body, c.dark, 2, 0.15);
      blob(g, 14, -99, 3.5, 17, c.accent, null, 0, 0.15);
      blob(g, 28, -60, 2.8, 2.2, c.accent);
    },
    eyes: 'round',
    cheeks: true,
  },
  dragon: {
    tail: (g, c) => {
      outlinedCurve(g, [-18, -18], [-46, -8], [-52, -34], c.body, c.dark, 9);
      triangle(
        g,
        [
          [-52, -44],
          [-58, -30],
          [-46, -32],
        ],
        c.accent,
        c.dark,
      );
    },
    back: (g, c) => {
      outlinedCurve(g, [-2, -78], [-16, -86], [-28, -82], c.accent, c.dark, 4);
      for (const [x, y] of [
        [-20, -46],
        [-24, -32],
        [-21, -18],
      ] as const) {
        triangle(
          g,
          [
            [x, y - 6],
            [x - 10, y],
            [x, y + 6],
          ],
          c.accent,
          c.dark,
        );
      }
    },
    front: (g, c) => {
      outlinedCurve(g, [12, -80], [8, -98], [-4, -102], c.accent, c.dark, 4);
      blob(g, 24, -58, 11, 8.5, c.body, c.dark);
      blob(g, 29, -60, 1.6, 2, c.dark);
      g.moveTo(30, -54)
        .quadraticCurveTo(46, -50, 42, -36)
        .stroke({ color: c.accent, width: 2, cap: 'round' });
    },
    eyes: 'round',
    cheeks: true,
  },
  horse: {
    tail: (g, c) => outlinedCurve(g, [-18, -30], [-42, -26], [-40, -6], c.accent, c.dark, 8),
    back: (g, c) => {
      // Mane down the back of the head and neck.
      outlinedCurve(g, [4, -92], [-14, -82], [-16, -52], c.accent, c.dark, 9);
      blob(g, 2, -96, 5, 11, c.body, c.dark, 2, -0.3);
    },
    front: (g, c) => {
      blob(g, 16, -96, 5, 11, c.body, c.dark, 2, 0.3);
      blob(g, 26, -54, 12, 9, c.belly, c.dark);
      blob(g, 30, -55, 1.6, 2, c.dark);
    },
    eyes: 'round',
    cheeks: false,
  },
  rat: {
    // Long thin pink tail, round ears, pointed snout: not a Rabbit.
    tail: (g, c) =>
      g
        .moveTo(-18, -16)
        .quadraticCurveTo(-48, -6, -44, -34)
        .stroke({ color: c.accent, width: 3, cap: 'round' }),
    back: (g, c) => {
      blob(g, -6, -92, 10, 10, c.body, c.dark);
      blob(g, -6, -92, 5.5, 5.5, c.accent);
    },
    front: (g, c) => {
      blob(g, 16, -94, 10, 10, c.body, c.dark);
      blob(g, 16, -94, 5.5, 5.5, c.accent);
      triangle(
        g,
        [
          [22, -64],
          [40, -56],
          [22, -48],
        ],
        c.body,
        c.dark,
      );
      blob(g, 40, -56, 2.6, 2.2, c.accent);
    },
    eyes: 'round',
    cheeks: true,
  },
  goat: {
    tail: (g, c) => blob(g, -20, -36, 6, 4, c.body, c.dark, 2, -0.6),
    back: (g, c) => outlinedCurve(g, [-2, -86], [-26, -104], [-18, -70], c.accent, c.dark, 6),
    front: (g, c) => {
      // Curved horns and a beard.
      outlinedCurve(g, [14, -88], [-8, -110], [0, -76], c.accent, c.dark, 6);
      blob(g, 26, -56, 11, 8, c.belly, c.dark);
      blob(g, 30, -57, 1.6, 2, c.dark);
      triangle(
        g,
        [
          [20, -50],
          [30, -50],
          [24, -34],
        ],
        c.belly,
        c.dark,
      );
    },
    eyes: 'round',
    cheeks: false,
  },
  rooster: {
    // Dark sickle tail feathers, a red comb and wattle, a yellow beak.
    tail: (g, c) => {
      outlinedCurve(g, [-16, -30], [-44, -50], [-40, -76], c.dark, c.dark, 7);
      outlinedCurve(g, [-16, -24], [-50, -30], [-48, -58], c.dark, c.dark, 6);
    },
    back: (g, c) => {
      blob(g, -2, -88, 6, 7, c.accent, c.dark);
      blob(g, 8, -92, 7, 8, c.accent, c.dark);
    },
    front: (g, c) => {
      blob(g, 18, -88, 6, 7, c.accent, c.dark);
      triangle(
        g,
        [
          [26, -64],
          [42, -58],
          [26, -52],
        ],
        c.cheek,
        c.dark,
      );
      blob(g, 26, -46, 4, 7, c.accent, c.dark);
    },
    eyes: 'round',
    cheeks: false,
  },
  tiger: {
    // A dark-tipped tail, round ears and a white muzzle.
    tail: (g, c) => {
      outlinedCurve(g, [-16, -26], [-46, -30], [-48, -58], c.body, c.dark, 7);
      blob(g, -48, -60, 5, 5, c.dark, c.dark);
    },
    back: (g, c) => blob(g, -6, -92, 7, 7, c.body, c.dark),
    front: (g, c) => {
      blob(g, 16, -94, 7, 7, c.body, c.dark);
      blob(g, 16, -94, 3.5, 3.5, c.cheek);
      blob(g, 28, -58, 11, 8, c.accent, c.dark);
      blob(g, 36, -60, 2.6, 2.2, c.dark);
    },
    eyes: 'round',
    cheeks: true,
  },
  monkey: {
    // A curly tail, big side ears and a tan face.
    tail: (g, c) => {
      outlinedCurve(g, [-16, -26], [-50, -24], [-44, -56], c.body, c.dark, 5);
      outlinedCurve(g, [-44, -56], [-36, -66], [-32, -54], c.body, c.dark, 5);
    },
    back: (g, c) => {
      blob(g, -18, -64, 9, 10, c.body, c.dark);
      blob(g, -18, -64, 5, 6, c.belly);
    },
    front: (g, c) => {
      blob(g, 14, -66, 9, 10, c.accent);
      blob(g, 24, -52, 12, 8, c.accent, c.dark);
      blob(g, 26, -54, 1.6, 1.4, c.dark);
      blob(g, 31, -54, 1.6, 1.4, c.dark);
    },
    eyes: 'round',
    cheeks: false,
  },
  pig: {
    // A corkscrew tail, floppy ears and a flat pink snout.
    tail: (g, c) => {
      outlinedCurve(g, [-22, -30], [-36, -28], [-34, -40], c.body, c.dark, 3);
      outlinedCurve(g, [-34, -40], [-28, -46], [-32, -50], c.body, c.dark, 3);
    },
    back: (g, c) => {
      blob(g, -14, -86, 9, 6, c.accent, c.dark, 2, -0.6);
    },
    front: (g, c) => {
      blob(g, 14, -88, 9, 6, c.accent, c.dark, 2, 0.6);
      blob(g, 30, -58, 9, 10, c.accent, c.dark);
      blob(g, 27, -58, 1.8, 2.6, c.dark);
      blob(g, 33, -58, 1.8, 2.6, c.dark);
    },
    eyes: 'round',
    cheeks: true,
  },
  dog: {
    // A wagging tail, long floppy ears and a cream snout with a black nose.
    tail: (g, c) => outlinedCurve(g, [-22, -30], [-38, -40], [-34, -58], c.body, c.dark, 4),
    back: (g, c) => blob(g, -12, -74, 7, 14, c.dark, c.dark, 2, 0.3),
    front: (g, c) => {
      blob(g, 28, -56, 10, 7, c.belly, c.dark);
      blob(g, 37, -59, 3, 2.4, c.dark);
      blob(g, 6, -70, 7, 14, c.dark, c.dark, 2, 0.15);
    },
    eyes: 'round',
    cheeks: false,
  },
};

/** What changes an animal's drawing (as opposed to its transform). */
export type AnimalLook = {
  readonly isStone: boolean;
  /** Arm raised for a spike instead of resting. */
  readonly isSpiking: boolean;
  /** From `animalVariantAt`. */
  readonly variant: number;
};

function drawAnimal(g: GraphicsContext, id: CharacterId, look: AnimalLook): void {
  const f = FEATURES[id];
  const c = look.isStone ? STONE_PALETTE : CHARACTER_ART[id].palette;

  f.tail(g, c);
  blob(g, -10, -3, 10, 5, c.body, c.dark);
  blob(g, 14, -3, 10, 5, c.body, c.dark);
  blob(g, 0, -30, 23, 26, c.body, c.dark);
  blob(g, 6, -26, 13, 16, c.belly);
  f.back(g, c);
  blob(g, 6, -62, 25, 21, c.body, c.dark);
  f.front(g, c, look.variant);

  if (f.eyes === 'slit') {
    for (const [ex, ey] of [
      [-2, -67],
      [17, -67],
    ] as const) {
      blob(g, ex, ey, 4.5, 5, look.isStone ? '#dddddd' : '#ffd93b', c.dark, 1.5);
      blob(g, ex + 0.5, ey, 1.2, 4, '#222222');
    }
  } else {
    blob(g, -2, -67, 4, 4.5, '#222222');
    blob(g, -0.8, -68.6, 1.5, 1.5, '#ffffff');
    blob(g, 17, -67, 4.5, 5, '#222222');
    blob(g, 18.5, -68.8, 1.7, 1.7, '#ffffff');
  }
  if (f.cheeks) {
    blob(g, -8, -56, 5, 4, c.cheek);
    blob(g, 24, -54, 5, 4, c.cheek);
  }

  if (look.isSpiking) blob(g, 18, -54, 5, 11, c.body, c.dark, 2, -0.5);
  else blob(g, 16, -30, 5, 9, c.body, c.dark, 2, 0.6);

  if (look.isStone) {
    g.moveTo(-6, -50)
      .lineTo(0, -40)
      .lineTo(-4, -30)
      .moveTo(10, -76)
      .lineTo(14, -66)
      .stroke({ color: '#555555', width: 1.5, cap: 'round', join: 'round' });
  }
}

/** Which alternate look an animal shows at this visual tick (0 for most). */
export function animalVariantAt(id: CharacterId, tick: number): number {
  return FEATURES[id].variantAt?.(tick) ?? 0;
}

export type AnimalArt = {
  /** The drawing for an animal and look, built once and shared by every view. */
  contextFor: (id: CharacterId, look: AnimalLook) => GraphicsContext;
  destroy: () => void;
};

/** Cache of animal drawings; one per renderer. */
export function createAnimalArt(): AnimalArt {
  const cache = new Map<string, GraphicsContext>();
  return {
    contextFor: (id, look) => {
      const key = `${id}|${look.isStone ? 1 : 0}|${look.isSpiking ? 1 : 0}|${look.variant}`;
      let context = cache.get(key);
      if (!context) {
        context = new GraphicsContext();
        drawAnimal(context, id, look);
        cache.set(key, context);
      }
      return context;
    },
    destroy: () => {
      for (const context of cache.values()) context.destroy();
      cache.clear();
    },
  };
}
