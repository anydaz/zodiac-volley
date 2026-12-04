import { describe, expect, it } from 'vitest';

import { Button, BUTTONS, horizontalOf, inputOf, isHeld, justPressed, NO_INPUT } from './input.ts';

describe('InputFrame', () => {
  it('gives every button its own bit and fits in one byte', () => {
    BUTTONS.forEach((bit, i) => expect(bit).toBe(1 << i));
    expect(inputOf(...BUTTONS)).toBeLessThan(256);
  });

  it('reports exactly the buttons that are held', () => {
    const input = inputOf(Button.Left, Button.Hit);
    expect(isHeld(input, Button.Left)).toBe(true);
    expect(isHeld(input, Button.Hit)).toBe(true);
    expect(isHeld(input, Button.Right)).toBe(false);
    expect(isHeld(input, Button.Skill)).toBe(false);
  });

  it('holds nothing when empty', () => {
    expect(inputOf()).toBe(NO_INPUT);
    for (const bit of BUTTONS) expect(isHeld(NO_INPUT, bit)).toBe(false);
  });
});

describe('justPressed', () => {
  it('fires only on the first frame a button is held', () => {
    const frames = [
      NO_INPUT,
      inputOf(Button.Hit),
      inputOf(Button.Hit),
      NO_INPUT,
      inputOf(Button.Hit),
    ];
    const presses = frames.map((input, i) =>
      justPressed(input, frames[i - 1] ?? NO_INPUT, Button.Hit),
    );
    expect(presses).toEqual([false, true, false, false, true]);
  });

  it('treats each button separately', () => {
    const prev = inputOf(Button.Hit);
    const input = inputOf(Button.Hit, Button.Skill);
    expect(justPressed(input, prev, Button.Hit)).toBe(false);
    expect(justPressed(input, prev, Button.Skill)).toBe(true);
  });
});

describe('horizontalOf', () => {
  it('reads left and right, and cancels when both are held', () => {
    expect(horizontalOf(inputOf(Button.Left))).toBe(-1);
    expect(horizontalOf(inputOf(Button.Right, Button.Up))).toBe(1);
    expect(horizontalOf(inputOf(Button.Left, Button.Right))).toBe(0);
    expect(horizontalOf(NO_INPUT)).toBe(0);
  });
});
