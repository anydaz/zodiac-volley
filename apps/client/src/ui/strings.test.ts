import { describe, expect, it } from 'vitest';

import { keyLabel, matchText } from './strings';

describe('keyLabel', () => {
  it.each([
    ['KeyA', 'A'],
    ['Digit7', '7'],
    ['ArrowUp', '↑'],
    ['ShiftRight', 'Right Shift'],
    ['Numpad4', 'Num 4'],
    ['F5', 'F5'],
  ])('%s → %s', (code, label) => {
    expect(keyLabel(code)).toBe(label);
  });
});

describe('matchText', () => {
  it('speaks to the human against the CPU', () => {
    expect(matchText(true).pointScored(0)).toBe('You score!');
    expect(matchText(true).pointScored(1)).toBe('CPU scores!');
  });

  it('names both players in versus', () => {
    expect(matchText(false).pointScored(1)).toBe('Player 2 scores!');
  });
});
