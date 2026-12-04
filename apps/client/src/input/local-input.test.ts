import { Button, inputOf, NO_INPUT } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { DEFAULT_BINDINGS } from './bindings';
import type { Keyboard } from './keyboard';
import { createLocalInput } from './local-input';
import type { GamepadLike } from './read-input';
import { fakePad } from './test-support';

function setup(keys: string[], pads: GamepadLike[] = []) {
  const held = new Set(keys);
  const keyboard: Keyboard = {
    latch: () => held,
    capture: () => undefined,
    destroy: () => undefined,
  };
  const input = createLocalInput(
    keyboard,
    () => pads,
    () => DEFAULT_BINDINGS,
  );
  input.poll();
  return input;
}

describe('createLocalInput', () => {
  it('splits the keyboard between two players in versus mode', () => {
    const input = setup(['KeyA', 'ArrowUp']);
    expect(input.read(0, 'versus')).toBe(Button.Left);
    expect(input.read(1, 'versus')).toBe(Button.Up);
  });

  it('gives the solo player every key', () => {
    const input = setup(['ArrowLeft', 'Enter']);
    expect(input.read(0, 'solo')).toBe(inputOf(Button.Left, Button.Hit));
  });

  it('gives each versus player their own gamepad', () => {
    const input = setup([], [fakePad([0]), fakePad([2])]);
    expect(input.read(0, 'versus')).toBe(Button.Up);
    expect(input.read(1, 'versus')).toBe(Button.Hit);
  });

  it('lets the solo player use any gamepad', () => {
    const input = setup([], [fakePad(), fakePad([1])]);
    expect(input.read(0, 'solo')).toBe(Button.Skill);
  });

  it('combines keyboard and gamepad', () => {
    const input = setup(['KeyD'], [fakePad([0])]);
    expect(input.read(0, 'versus')).toBe(inputOf(Button.Right, Button.Up));
  });

  it('reads nothing for player 2 without a second pad', () => {
    const input = setup([], [fakePad([0])]);
    expect(input.read(1, 'versus')).toBe(NO_INPUT);
  });

  it('only sees devices as of the last poll', () => {
    const held = new Set<string>();
    const keyboard: Keyboard = {
      latch: () => new Set(held),
      capture: () => undefined,
      destroy: () => undefined,
    };
    const input = createLocalInput(
      keyboard,
      () => [],
      () => DEFAULT_BINDINGS,
    );
    input.poll();
    held.add('KeyW');
    expect(input.read(0, 'versus')).toBe(NO_INPUT);
    input.poll();
    expect(input.read(0, 'versus')).toBe(Button.Up);
  });
});
