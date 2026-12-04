import dragonData from './sprites/dragon.json';
import dragonImageUrl from './sprites/dragon.png';
import oxData from './sprites/ox.json';
import oxImageUrl from './sprites/ox.png';
import rabbitData from './sprites/rabbit.json';
import rabbitImageUrl from './sprites/rabbit.png';
import snakeData from './sprites/snake.json';
import snakeImageUrl from './sprites/snake.png';

/**
 * Every character sprite sheet, by character id. Exports come from
 * tools/aseprite/export.sh; never load sprite files by path anywhere else.
 */
export const CHARACTER_SPRITES = {
  ox: { imageUrl: oxImageUrl, data: oxData as unknown },
  snake: { imageUrl: snakeImageUrl, data: snakeData as unknown },
  rabbit: { imageUrl: rabbitImageUrl, data: rabbitData as unknown },
  dragon: { imageUrl: dragonImageUrl, data: dragonData as unknown },
} as const;

export type CharacterId = keyof typeof CHARACTER_SPRITES;

export const CHARACTER_IDS = Object.keys(CHARACTER_SPRITES) as CharacterId[];

/**
 * Characters whose sheets are final art (PLAN A8) and replace the vector placeholders in
 * matches (P2.10). Add one once its art passes the asset lint and review in the Sprite Lab.
 * Dev builds can preview every sheet in matches with F3.
 */
export const MATCH_READY_SPRITES: readonly CharacterId[] = ['ox', 'snake', 'rabbit', 'dragon'];
