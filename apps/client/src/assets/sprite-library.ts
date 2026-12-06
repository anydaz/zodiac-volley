import { CHARACTER_IDS, type CharacterId as SimCharacterId } from '@zodiac/sim';

import { loadCharacter, type CharacterAnimations } from './load-character';
import { MATCH_READY_SPRITES } from './manifest';

/** Loaded animations for every playable character. */
export type SpriteLibrary = ReadonlyMap<SimCharacterId, CharacterAnimations>;

/** Loads the sprite sheet of every animal in the sim roster (a few small PNGs). */
export async function loadSpriteLibrary(): Promise<SpriteLibrary> {
  const entries = await Promise.all(
    CHARACTER_IDS.map(async (id) => [id, await loadCharacter(id)] as const),
  );
  return new Map(entries);
}

/** The sheet a character uses in matches: only those in `MATCH_READY_SPRITES`. */
export function matchReadySheet(
  library: SpriteLibrary,
  id: SimCharacterId,
): CharacterAnimations | undefined {
  return MATCH_READY_SPRITES.includes(id) ? library.get(id) : undefined;
}
