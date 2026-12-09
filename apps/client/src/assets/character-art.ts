import type { SpriteId } from './manifest';

/** The five colour slots every animal is drawn with (art.md → Palette; prototype `pal`). */
export type AnimalPalette = {
  readonly body: string;
  readonly belly: string;
  readonly dark: string;
  readonly accent: string;
  readonly cheek: string;
};

export type CharacterArt = {
  /** Shown in the HUD and on the select screen. */
  readonly emoji: string;
  /** Middle of the head in the match sprite frames (art px): the HUD ring shows around it. */
  readonly hudHead: { readonly x: number; readonly y: number };
  readonly palette: AnimalPalette;
  /** Stat bar colour on the select screen (the body colour unless that is too pale). */
  readonly barColor: string;
};

/**
 * Visual identity per animal, art-only ones included. Gameplay numbers are in `@zodiac/sim`;
 * names in `ui/strings`.
 */
export const CHARACTER_ART: Readonly<Record<SpriteId, CharacterArt>> = {
  ox: {
    emoji: '🐂',
    hudHead: { x: 34, y: 25 },
    palette: {
      body: '#8a5a3c',
      belly: '#e2c29d',
      dark: '#3b2414',
      accent: '#f3ead7',
      cheek: '#e9b7a6',
    },
    barColor: '#8a5a3c',
  },
  snake: {
    emoji: '🐍',
    hudHead: { x: 38, y: 28 },
    palette: {
      body: '#5fb44a',
      belly: '#ece38f',
      dark: '#22451a',
      accent: '#e04848',
      cheek: '#3f8a33',
    },
    barColor: '#5fb44a',
  },
  rabbit: {
    emoji: '🐇',
    hudHead: { x: 34, y: 31 },
    palette: {
      body: '#f6f2ee',
      belly: '#ffffff',
      dark: '#6b5a55',
      accent: '#f5a3b5',
      cheek: '#f7b6c4',
    },
    barColor: '#e88aa0',
  },
  dragon: {
    emoji: '🐉',
    hudHead: { x: 37, y: 27 },
    palette: {
      body: '#d8433a',
      belly: '#f6d48a',
      dark: '#5a1410',
      accent: '#f2c14e',
      cheek: '#f28b6a',
    },
    barColor: '#d8433a',
  },
  rat: {
    emoji: '🐀',
    hudHead: { x: 37, y: 36 },
    palette: {
      body: '#827468',
      belly: '#d3c5b3',
      dark: '#3a302d',
      accent: '#ea929e',
      cheek: '#eda9ab',
    },
    barColor: '#827468',
  },
  horse: {
    emoji: '🐎',
    hudHead: { x: 38, y: 34 },
    palette: {
      body: '#c27440',
      belly: '#efc797',
      dark: '#45281b',
      accent: '#57301f',
      cheek: '#e8b48f',
    },
    barColor: '#c27440',
  },
  goat: {
    emoji: '🐐',
    hudHead: { x: 38, y: 28 },
    palette: {
      body: '#eee0bf',
      belly: '#f9f2e2',
      dark: '#4c4136',
      accent: '#a2917a',
      cheek: '#dccab2',
    },
    barColor: '#a2917a',
  },
  rooster: {
    emoji: '🐓',
    hudHead: { x: 37, y: 33 },
    palette: {
      body: '#d2683a',
      belly: '#f3d9a6',
      dark: '#1f4a44',
      accent: '#e03c3c',
      cheek: '#f0b93a',
    },
    barColor: '#d2683a',
  },
  tiger: {
    emoji: '🐅',
    hudHead: { x: 37, y: 27 },
    palette: {
      body: '#e8892c',
      belly: '#f6ead2',
      dark: '#2b1d14',
      accent: '#fbf6ec',
      cheek: '#f0a58c',
    },
    barColor: '#e8892c',
  },
  monkey: {
    emoji: '🐒',
    hudHead: { x: 37, y: 27 },
    palette: {
      body: '#8a5a3b',
      belly: '#eac394',
      dark: '#3a2418',
      accent: '#f3d3a8',
      cheek: '#f0a58c',
    },
    barColor: '#8a5a3b',
  },
  pig: {
    emoji: '🐖',
    hudHead: { x: 37, y: 27 },
    palette: {
      body: '#efa5b1',
      belly: '#fad3d6',
      dark: '#5c3a3e',
      accent: '#e58598',
      cheek: '#f497a7',
    },
    barColor: '#e58598',
  },
  dog: {
    emoji: '🐕',
    hudHead: { x: 36, y: 27 },
    palette: {
      body: '#c98f4f',
      belly: '#f6e6c8',
      dark: '#6b4630',
      accent: '#8a5d3d',
      cheek: '#ef8f9c',
    },
    barColor: '#c98f4f',
  },
};

/** Every animal turns this grey while petrified by Stone Gaze. */
export const STONE_PALETTE: AnimalPalette = {
  body: '#9b9b9b',
  belly: '#c6c6c6',
  dark: '#454545',
  accent: '#b4b4b4',
  cheek: '#a9a9a9',
};
