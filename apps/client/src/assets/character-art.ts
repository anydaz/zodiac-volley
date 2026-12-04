import type { CharacterId } from '@zodiac/sim';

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

/** Visual identity per animal. Gameplay numbers are in `@zodiac/sim`; names in `ui/strings`. */
export const CHARACTER_ART: Readonly<Record<CharacterId, CharacterArt>> = {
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
};

/** Every animal turns this grey while petrified by Stone Gaze. */
export const STONE_PALETTE: AnimalPalette = {
  body: '#9b9b9b',
  belly: '#c6c6c6',
  dark: '#454545',
  accent: '#b4b4b4',
  cheek: '#a9a9a9',
};
