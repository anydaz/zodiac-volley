import oxData from './sprites/ox.json';
import oxImageUrl from './sprites/ox.png';
import snakeData from './sprites/snake.json';
import snakeImageUrl from './sprites/snake.png';

/**
 * Every character sprite sheet, by character id. Exports come from
 * tools/aseprite/export.sh; never load sprite files by path anywhere else.
 */
export const CHARACTER_SPRITES = {
  ox: { imageUrl: oxImageUrl, data: oxData as unknown },
  snake: { imageUrl: snakeImageUrl, data: snakeData as unknown },
} as const;

export type CharacterId = keyof typeof CHARACTER_SPRITES;

export const CHARACTER_IDS = Object.keys(CHARACTER_SPRITES) as CharacterId[];
