import type { MatchConfig, Side } from '@zodiac/sim';
import { writable, type Readable } from 'svelte/store';

/** 1 player against the CPU, 2 players on one keyboard / two pads, or online 1v1. */
export type GameMode = 'cpu' | 'versus' | 'online';

/** A match on screen: the config it was started with. */
export type MatchInfo = { readonly mode: GameMode; readonly config: MatchConfig };

/**
 * Where the app is. One union instead of flags, so impossible combinations (paused on the
 * title screen) can't be represented (frontend.md → Svelte UI).
 */
export type Screen =
  | { readonly name: 'title' }
  | { readonly name: 'modeSelect' }
  | { readonly name: 'select'; readonly mode: GameMode }
  | ({ readonly name: 'match' } & MatchInfo)
  | ({ readonly name: 'paused' } & MatchInfo)
  | ({
      readonly name: 'results';
      readonly winner: Side;
      readonly score: readonly [number, number];
    } & MatchInfo)
  | { readonly name: 'settings'; readonly returnTo: Screen }
  /** Guest name, sign-in with Google / Discord, choosing a display name (P5.2). */
  | { readonly name: 'account' }
  /** Online: quick match, private room or join by code. */
  | { readonly name: 'online' }
  | { readonly name: 'onlineJoin' }
  /** Online before a match: connecting, waiting, character select, countdown, or an error. */
  | { readonly name: 'onlineRoom' }
  | ({ readonly name: 'onlineResults' } & MatchInfo);

export type ScreenName = Screen['name'];

export type ScreenStore = Readable<Screen> & {
  get: () => Screen;
  go: (next: Screen) => void;
};

export function createScreenStore(initial: Screen = { name: 'title' }): ScreenStore {
  let current = initial;
  const { subscribe, set } = writable(current);
  return {
    subscribe,
    get: () => current,
    go: (next) => {
      current = next;
      set(next);
    },
  };
}

/** The match a screen belongs to, if any (pause, results and settings-from-pause keep it). */
export function matchOf(screen: Screen): MatchInfo | null {
  switch (screen.name) {
    case 'match':
    case 'paused':
    case 'results':
    case 'onlineResults':
      return { mode: screen.mode, config: screen.config };
    case 'settings':
      return matchOf(screen.returnTo);
    default:
      return null;
  }
}
