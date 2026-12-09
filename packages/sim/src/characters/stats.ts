import { CHARACTERS, type CharacterId } from './roster.ts';

/** Physics derived from a character's stats. Looked up, never stored in state. */
export type CharacterPhysics = {
  /** Run speed, px per frame. */
  readonly runSpeed: number;
  /** Multiplier on ball speed for hits and spikes. */
  readonly power: number;
  /** Hitbox radius, world px. */
  readonly radius: number;
  /** Jump take-off velocity (negative = up), px per frame. */
  readonly jumpVelocity: number;
};

// How stats turn into physics (prototype STAT table). Stat 1 → 5:
/** Run speed 4.8 → 8 px/frame. */
export const runSpeedOf = (speed: number): number => 4 + speed * 0.8;
/** Ball speed ×0.925 → ×1.225. */
export const powerOf = (power: number): number => 0.85 + power * 0.075;
/** Hitbox radius 32 → 48 px. */
export const radiusOf = (size: number): number => 28 + size * 4;
/** Bigger animals jump lower: -16.5 → -13.7 px/frame. */
export const jumpVelocityOf = (size: number): number => -(17.2 - size * 0.7);

const physicsFor = (id: CharacterId): CharacterPhysics => {
  const { speed, power, size } = CHARACTERS[id].stats;
  return {
    runSpeed: runSpeedOf(speed),
    power: powerOf(power),
    radius: radiusOf(size),
    jumpVelocity: jumpVelocityOf(size),
  };
};

const PHYSICS: Readonly<Record<CharacterId, CharacterPhysics>> = {
  ox: physicsFor('ox'),
  snake: physicsFor('snake'),
  rabbit: physicsFor('rabbit'),
  dragon: physicsFor('dragon'),
  horse: physicsFor('horse'),
  rat: physicsFor('rat'),
  goat: physicsFor('goat'),
  rooster: physicsFor('rooster'),
  tiger: physicsFor('tiger'),
  monkey: physicsFor('monkey'),
  pig: physicsFor('pig'),
  dog: physicsFor('dog'),
};

/** Physics for an animal. */
export function physicsOf(id: CharacterId): CharacterPhysics {
  return PHYSICS[id];
}

/** Hitbox radius in world px. */
export function hitboxRadius(id: CharacterId): number {
  return PHYSICS[id].radius;
}

/** Height of the hitbox centre above the feet: one radius, half a radius while diving. */
export function hitboxCentreAboveFeet(id: CharacterId, isDiving: boolean): number {
  const r = PHYSICS[id].radius;
  return isDiving ? r * 0.5 : r;
}
