import type { Action, PlayerSlot } from '../input/bindings';
import type { GameMode } from '../state/screen';

/** What the screens can ask for. Implemented in `main.ts`; components stay side-effect free. */
export type UiActions = {
  readonly play: () => void;
  readonly openSettings: () => void;
  /** Escape / B / Back: one step up from wherever we are. */
  readonly back: () => void;
  readonly chooseMode: (mode: GameMode) => void;
  /** A card was clicked on the select screen. */
  readonly pickCard: (index: number) => void;
  readonly resume: () => void;
  readonly quitToMenu: () => void;
  readonly rematch: () => void;
  readonly pickAgain: () => void;
  readonly setVolume: (volume: number) => void;
  readonly setMuted: (isMuted: boolean) => void;
  readonly rebind: (slot: PlayerSlot, action: Action, code: string) => void;
  readonly resetControls: () => void;
  // Online (P4.9)
  readonly quickMatch: () => void;
  readonly createRoom: () => void;
  readonly openJoin: () => void;
  readonly joinRoom: (code: string) => void;
  /** A card was clicked on the online select screen: point at it and lock in. */
  readonly pickOnlineCard: (index: number) => void;
  /** Leaves the online room (a forfeit mid-match) for the online menu. */
  readonly leaveOnline: () => void;
  readonly onlineRematch: () => void;
};
