import { CHARACTER_IDS, type CharacterId } from '@zodiac/sim';

import type { GameMode } from './screen';

// Character select, as in the prototype: each player moves a cursor and locks in; against the
// CPU, locking in makes the CPU "roll" through animals before it settles. Pure functions over
// plain data; the loop feeds them input edges and ticks, Svelte only draws the result.

/** How long the CPU's cursor shuffles before it settles, in ticks. */
export const CPU_ROLL_TICKS = 45;
/** The CPU's cursor jumps every this many ticks while rolling. */
export const CPU_ROLL_STEP_TICKS = 5;
/** Pause with both players locked before the match starts, in ticks. */
export const START_DELAY_TICKS = 40;

export type Cursor = {
  readonly index: number;
  readonly isLocked: boolean;
};

export type SelectState = {
  readonly mode: GameMode;
  readonly cursors: readonly [Cursor, Cursor];
  /** Ticks left in the CPU's roll; 0 = not rolling. */
  readonly cpuRollTicks: number;
  /** Ticks both players have been locked in. */
  readonly lockedTicks: number;
};

export type Slot = 0 | 1;

const count = CHARACTER_IDS.length;

/** Cards per row: the select grid has two rows, the first holding half the roster rounded up. */
export const rowLength = (total: number): number => Math.ceil(total / 2);

/** A fresh select screen; cursors start where they were last time. */
export function createSelect(mode: GameMode, startIndexes: readonly [number, number]): SelectState {
  return {
    mode,
    cursors: [
      { index: startIndexes[0], isLocked: false },
      { index: startIndexes[1], isLocked: false },
    ],
    cpuRollTicks: 0,
    lockedTicks: 0,
  };
}

/** True if a human controls this slot (the CPU's slot ignores input). */
export const isHuman = (s: SelectState, slot: Slot): boolean => slot === 0 || s.mode === 'versus';

const withCursor = (s: SelectState, slot: Slot, cursor: Cursor): SelectState => ({
  ...s,
  cursors: slot === 0 ? [cursor, s.cursors[1]] : [s.cursors[0], cursor],
});

export type Move = 'left' | 'right' | 'up' | 'down';

/**
 * The card one move away on a grid of `total` cards in rows of `rowLength(total)`. Left and right
 * wrap within the row; up and down switch rows in the same column, wrapping, and clamp to the last
 * card of a short row.
 */
export function stepOnGrid(index: number, move: Move, total: number = count): number {
  const perRow = rowLength(total);
  const rows = Math.ceil(total / perRow);
  const vertical = move === 'up' ? -1 : move === 'down' ? 1 : 0;
  const row = (Math.floor(index / perRow) + vertical + rows) % rows;
  const start = row * perRow;
  const size = Math.min(perRow, total - start);
  const column = index % perRow;
  if (vertical !== 0) return start + Math.min(column, size - 1);
  const dir = move === 'left' ? -1 : 1;
  return start + ((column + dir + size) % size);
}

/** Moves a player's cursor one card on the grid. No effect once locked. */
export function moveCursor(s: SelectState, slot: Slot, move: Move): SelectState {
  const cursor = s.cursors[slot];
  if (!isHuman(s, slot) || cursor.isLocked) return s;
  return withCursor(s, slot, { ...cursor, index: stepOnGrid(cursor.index, move) });
}

/** Puts a player's cursor on an animal (mouse / touch). */
export function pointCursor(s: SelectState, slot: Slot, index: number): SelectState {
  const cursor = s.cursors[slot];
  if (!isHuman(s, slot) || cursor.isLocked || index < 0 || index >= count) return s;
  return withCursor(s, slot, { ...cursor, index });
}

/** Locks a player in. Against the CPU, this starts the CPU's roll. */
export function confirm(s: SelectState, slot: Slot): SelectState {
  const cursor = s.cursors[slot];
  if (!isHuman(s, slot) || cursor.isLocked) return s;
  const next = withCursor(s, slot, { ...cursor, isLocked: true });
  return s.mode === 'cpu' ? { ...next, cpuRollTicks: CPU_ROLL_TICKS } : next;
}

/** Unlocks a player, unless the match is already settled (the CPU has picked). */
export function cancel(s: SelectState, slot: Slot): SelectState {
  const cursor = s.cursors[slot];
  if (!isHuman(s, slot) || !cursor.isLocked) return s;
  if (s.mode === 'cpu' && s.cursors[1].isLocked) return s;
  return {
    ...withCursor(s, slot, { ...cursor, isLocked: false }),
    cpuRollTicks: 0,
    lockedTicks: 0,
  };
}

export type SelectTick = {
  readonly state: SelectState;
  /** The CPU's cursor jumped (for the blip sound). */
  readonly hasRolled: boolean;
  /** Both picked and the pause is over: start the match with these animals. */
  readonly picked: readonly [CharacterId, CharacterId] | null;
};

/** One tick: the CPU's roll, then the start countdown. `random` is in [0, 1). */
export function tickSelect(s: SelectState, random: () => number): SelectTick {
  let next = s;
  let hasRolled = false;
  if (next.cpuRollTicks > 0) {
    const ticks = next.cpuRollTicks - 1;
    const cpu = next.cursors[1];
    hasRolled = ticks % CPU_ROLL_STEP_TICKS === 0;
    const index = hasRolled ? Math.floor(random() * count) : cpu.index;
    next = {
      ...withCursor(next, 1, { index, isLocked: ticks === 0 }),
      cpuRollTicks: ticks,
    };
  }
  const isBothLocked = next.cursors[0].isLocked && next.cursors[1].isLocked;
  next = { ...next, lockedTicks: isBothLocked ? next.lockedTicks + 1 : 0 };
  const picked =
    next.lockedTicks > START_DELAY_TICKS
      ? ([characterAt(next.cursors[0].index), characterAt(next.cursors[1].index)] as const)
      : null;
  return { state: next, hasRolled, picked };
}

/** The animal at a roster position. */
export function characterAt(index: number): CharacterId {
  const id = CHARACTER_IDS[index];
  if (!id) throw new RangeError(`No character at index ${index}`);
  return id;
}
