import type { CharacterId as SimCharacterId } from '@zodiac/sim';

import { loadCharacter, type CharacterAnimations } from './load-character';
import { CHARACTER_IDS } from './manifest';

/** Loaded animations for every character that has a sprite sheet. */
export type SpriteLibrary = ReadonlyMap<SimCharacterId, CharacterAnimations>;

/** Loads every sprite sheet in the manifest (a few small PNGs). */
export async function loadSpriteLibrary(): Promise<SpriteLibrary> {
  const entries = await Promise.all(
    CHARACTER_IDS.map(async (id) => [id, await loadCharacter(id)] as const),
  );
  return new Map(entries);
}
