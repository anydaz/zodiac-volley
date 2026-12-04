import { describe, expect, it } from 'vitest';

import { Button, BUTTONS, inputOf, isHeld, NO_INPUT } from './input.ts';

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
