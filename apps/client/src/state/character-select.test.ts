import { CHARACTER_IDS } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import {
  cancel,
  confirm,
  CPU_ROLL_STEP_TICKS,
  CPU_ROLL_TICKS,
  createSelect,
  moveCursor,
  pointCursor,
  START_DELAY_TICKS,
  tickSelect,
  type SelectState,
} from './character-select';

/** Index of the last animal in the roster. */
const LAST = CHARACTER_IDS.length - 1;

const ticks = (s: SelectState, n: number, random = () => 0.6) => {
  let state = s;
  let rolls = 0;
  let picked = null;
  for (let i = 0; i < n; i++) {
    const t = tickSelect(state, random);
    state = t.state;
    if (t.hasRolled) rolls += 1;
    picked ??= t.picked;
  }
  return { state, rolls, picked };
};

describe('character select', () => {
  it('moves the cursor and wraps around the roster', () => {
    let s = createSelect('versus', [0, 1]);
    s = moveCursor(s, 0, -1);
    expect(s.cursors[0].index).toBe(LAST);
    s = moveCursor(s, 1, 1);
    expect(s.cursors[1].index).toBe(2);
  });

  it('does not move a locked cursor', () => {
    const s = confirm(createSelect('versus', [0, 1]), 0);
    expect(moveCursor(s, 0, 1).cursors[0].index).toBe(0);
    expect(pointCursor(s, 0, 2).cursors[0].index).toBe(0);
  });

  it('ignores input for the CPU’s slot', () => {
    const s = createSelect('cpu', [0, 1]);
    expect(moveCursor(s, 1, 1)).toBe(s);
    expect(confirm(s, 1)).toBe(s);
  });

  it('starts a versus match once both lock in and the pause is over', () => {
    let s = createSelect('versus', [2, 3]);
    s = confirm(confirm(s, 0), 1);
    expect(ticks(s, START_DELAY_TICKS).picked).toBeNull();
    expect(ticks(s, START_DELAY_TICKS + 1).picked).toEqual(['rabbit', 'dragon']);
  });

  it('restarts the pause when a player unlocks', () => {
    let s = confirm(confirm(createSelect('versus', [0, 1]), 0), 1);
    s = ticks(s, 30).state;
    s = confirm(cancel(s, 1), 1);
    expect(ticks(s, START_DELAY_TICKS).picked).toBeNull();
  });

  it('makes the CPU roll through animals, then pick', () => {
    let s = confirm(createSelect('cpu', [0, 1]), 0);
    expect(s.cpuRollTicks).toBe(CPU_ROLL_TICKS);
    const rolled = ticks(s, CPU_ROLL_TICKS, () => 0.99);
    s = rolled.state;
    expect(rolled.rolls).toBe(CPU_ROLL_TICKS / CPU_ROLL_STEP_TICKS);
    expect(s.cursors[1]).toEqual({ index: LAST, isLocked: true });
    expect(ticks(s, START_DELAY_TICKS + 1).picked).toEqual(['ox', CHARACTER_IDS[LAST]]);
  });

  it('lets the player back out while the CPU is still rolling, not after', () => {
    const rolling = ticks(confirm(createSelect('cpu', [0, 1]), 0), 10).state;
    const backedOut = cancel(rolling, 0);
    expect(backedOut.cursors[0].isLocked).toBe(false);
    expect(backedOut.cpuRollTicks).toBe(0);

    const settled = ticks(rolling, CPU_ROLL_TICKS).state;
    expect(cancel(settled, 0)).toBe(settled);
  });
});
