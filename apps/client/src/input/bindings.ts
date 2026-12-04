import { Button } from '@zodiac/sim';

/** What a player can do; each maps to one sim `Button`. */
export const ACTIONS = ['left', 'right', 'up', 'down', 'hit', 'skill'] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_BUTTON: Readonly<Record<Action, Button>> = {
  left: Button.Left,
  right: Button.Right,
  up: Button.Up,
  down: Button.Down,
  hit: Button.Hit,
  skill: Button.Skill,
};

/** A gamepad control in the standard mapping: a button, or one direction of an axis. */
export type GamepadControl =
  | { readonly kind: 'button'; readonly index: number }
  | { readonly kind: 'axis'; readonly index: number; readonly dir: -1 | 1 };

/** `KeyboardEvent.code`s (layout-independent) per action. */
export type KeyBindings = Readonly<Record<Action, readonly string[]>>;
export type GamepadBindings = Readonly<Record<Action, readonly GamepadControl[]>>;

export type PlayerBindings = {
  readonly keys: KeyBindings;
  readonly gamepad: GamepadBindings;
};

/** Local players 1 and 2 (one keyboard, or one pad each). */
export type PlayerSlot = 0 | 1;

export type Bindings = {
  readonly players: readonly [PlayerBindings, PlayerBindings];
};

const button = (index: number): GamepadControl => ({ kind: 'button', index });
const axis = (index: number, dir: -1 | 1): GamepadControl => ({ kind: 'axis', index, dir });

// Standard mapping: 0 A/Cross, 1 B/Circle, 2 X/Square, 3 Y/Triangle, 12–15 d-pad; axes 0/1 left stick.
const DEFAULT_GAMEPAD: GamepadBindings = {
  left: [button(14), axis(0, -1)],
  right: [button(15), axis(0, 1)],
  up: [button(0), button(12)],
  down: [button(13), axis(1, 1)],
  hit: [button(2), button(5)],
  skill: [button(1), button(3)],
};

/** The prototype's controls: P1 on WASD + Z/X, P2 on the arrows + Enter/Right Shift. */
export const DEFAULT_BINDINGS: Bindings = {
  players: [
    {
      keys: {
        left: ['KeyA'],
        right: ['KeyD'],
        up: ['KeyW'],
        down: ['KeyS'],
        hit: ['KeyZ', 'Space'],
        skill: ['KeyX'],
      },
      gamepad: DEFAULT_GAMEPAD,
    },
    {
      keys: {
        left: ['ArrowLeft'],
        right: ['ArrowRight'],
        up: ['ArrowUp'],
        down: ['ArrowDown'],
        hit: ['Enter', 'NumpadEnter'],
        skill: ['ShiftRight', 'Slash'],
      },
      gamepad: DEFAULT_GAMEPAD,
    },
  ],
};

const mapActions = <T>(fn: (action: Action) => readonly T[]): Record<Action, readonly T[]> => ({
  left: fn('left'),
  right: fn('right'),
  up: fn('up'),
  down: fn('down'),
  hit: fn('hit'),
  skill: fn('skill'),
});

/** 1 player vs CPU: both players' keys drive the one human, like the prototype. */
export function soloKeys(bindings: Bindings): KeyBindings {
  const [p1, p2] = bindings.players;
  return mapActions((action) => [...new Set([...p1.keys[action], ...p2.keys[action]])]);
}

/** Every key code bound to any action, for `preventDefault` during play. */
export function boundCodes(bindings: Bindings): ReadonlySet<string> {
  const codes = new Set<string>();
  for (const player of bindings.players) {
    for (const action of ACTIONS) for (const code of player.keys[action]) codes.add(code);
  }
  return codes;
}

/**
 * Binds `code` to one player's action, replacing that action's keys. The key is taken off
 * every other action of both players, so one key never does two things.
 */
export function rebindKey(
  bindings: Bindings,
  slot: PlayerSlot,
  action: Action,
  code: string,
): Bindings {
  const rebound = bindings.players.map((player, i) => ({
    ...player,
    keys: mapActions((a) =>
      i === slot && a === action ? [code] : player.keys[a].filter((c) => c !== code),
    ),
  }));
  return { players: [rebound[0] ?? bindings.players[0], rebound[1] ?? bindings.players[1]] };
}

// ---------- validation (bindings come back from localStorage) ----------

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

const isControl = (value: unknown): value is GamepadControl => {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as { kind?: unknown; index?: unknown; dir?: unknown };
  if (!Number.isInteger(c.index) || (c.index as number) < 0) return false;
  if (c.kind === 'button') return true;
  return c.kind === 'axis' && (c.dir === -1 || c.dir === 1);
};

const parsePlayer = (value: unknown): PlayerBindings | null => {
  if (typeof value !== 'object' || value === null) return null;
  const p = value as { keys?: Record<string, unknown>; gamepad?: Record<string, unknown> };
  if (typeof p.keys !== 'object' || typeof p.gamepad !== 'object' || !p.keys || !p.gamepad) {
    return null;
  }
  const { keys, gamepad } = p;
  for (const action of ACTIONS) {
    const pad = gamepad[action];
    if (!isStringList(keys[action]) || !Array.isArray(pad) || !pad.every(isControl)) return null;
  }
  return {
    keys: mapActions((a) => keys[a] as string[]),
    gamepad: mapActions((a) => gamepad[a] as GamepadControl[]),
  };
};

/** Validates stored bindings; `null` if they're from an older format or corrupted. */
export function parseBindings(value: unknown): Bindings | null {
  if (typeof value !== 'object' || value === null) return null;
  const players = (value as { players?: unknown }).players;
  if (!Array.isArray(players) || players.length !== 2) return null;
  const p1 = parsePlayer(players[0]);
  const p2 = parsePlayer(players[1]);
  return p1 && p2 ? { players: [p1, p2] } : null;
}
