import type { CharacterId as SimCharacterId } from '@zodiac/sim';

import dragonData from './sprites/dragon.json';
import dragonImageUrl from './sprites/dragon.png';
import goatData from './sprites/goat.json';
import goatImageUrl from './sprites/goat.png';
import monkeyData from './sprites/monkey.json';
import monkeyImageUrl from './sprites/monkey.png';
import dogData from './sprites/dog.json';
import dogImageUrl from './sprites/dog.png';
import pigData from './sprites/pig.json';
import pigImageUrl from './sprites/pig.png';
import horseData from './sprites/horse.json';
import horseImageUrl from './sprites/horse.png';
import oxData from './sprites/ox.json';
import oxImageUrl from './sprites/ox.png';
import rabbitData from './sprites/rabbit.json';
import rabbitImageUrl from './sprites/rabbit.png';
import ratData from './sprites/rat.json';
import ratImageUrl from './sprites/rat.png';
import roosterData from './sprites/rooster.json';
import roosterImageUrl from './sprites/rooster.png';
import snakeData from './sprites/snake.json';
import snakeImageUrl from './sprites/snake.png';
import tigerData from './sprites/tiger.json';
import tigerImageUrl from './sprites/tiger.png';

/**
 * Every character sprite sheet, by character id. Exports come from
 * tools/aseprite/export.sh; never load sprite files by path anywhere else.
 */
export const CHARACTER_SPRITES = {
  ox: { imageUrl: oxImageUrl, data: oxData as unknown },
  snake: { imageUrl: snakeImageUrl, data: snakeData as unknown },
  rabbit: { imageUrl: rabbitImageUrl, data: rabbitData as unknown },
  dragon: { imageUrl: dragonImageUrl, data: dragonData as unknown },
  rat: { imageUrl: ratImageUrl, data: ratData as unknown },
  horse: { imageUrl: horseImageUrl, data: horseData as unknown },
  goat: { imageUrl: goatImageUrl, data: goatData as unknown },
  rooster: { imageUrl: roosterImageUrl, data: roosterData as unknown },
  tiger: { imageUrl: tigerImageUrl, data: tigerData as unknown },
  monkey: { imageUrl: monkeyImageUrl, data: monkeyData as unknown },
  pig: { imageUrl: pigImageUrl, data: pigData as unknown },
  dog: { imageUrl: dogImageUrl, data: dogData as unknown },
} as const;

/** A character with a sprite sheet: every sim animal, plus art made ahead of the roster. */
export type SpriteId = keyof typeof CHARACTER_SPRITES;

export const SPRITE_IDS = Object.keys(CHARACTER_SPRITES) as SpriteId[];

/** Animals whose art is done but who aren't in the sim roster yet (`artOnly` in characters.json). */
export type ArtOnlyId = Exclude<SpriteId, SimCharacterId>;

/**
 * Size stat of each art-only animal, as in characters.json, so the Sprite Lab can draw its
 * hitbox before the sim knows it. Remove an animal here when it joins the sim roster.
 */
export const ART_ONLY_SIZES: Readonly<Record<ArtOnlyId, number>> = {};

/**
 * Characters whose sheets are final art (PLAN A8) and replace the vector placeholders in
 * matches (P2.10). Add one once its art passes the asset lint and review in the Sprite Lab.
 * Dev builds can preview every sheet in matches with F3.
 */
export const MATCH_READY_SPRITES: readonly SpriteId[] = [
  'ox',
  'snake',
  'rabbit',
  'dragon',
  'horse',
  'rat',
  'goat',
  'rooster',
  'tiger',
  'monkey',
  'pig',
  'dog',
];
