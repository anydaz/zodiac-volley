import { Button, inputOf, NO_INPUT } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { DEFAULT_BINDINGS } from './bindings';
import { inputFromGamepad, inputFromKeys } from './read-input';
import { fakePad } from './test-support';

const P1 = DEFAULT_BINDINGS.players[0];

describe('inputFromKeys', () => {
  it('maps held keys to buttons', () => {
    expect(inputFromKeys(new Set(['KeyA', 'KeyW', 'KeyZ']), P1.keys)).toBe(
      inputOf(Button.Left, Button.Up, Button.Hit),
    );
  });

  it('accepts any of an action’s keys', () => {
    expect(inputFromKeys(new Set(['Space']), P1.keys)).toBe(Button.Hit);
  });

  it('ignores keys bound to the other player', () => {
    expect(inputFromKeys(new Set(['ArrowLeft', 'Enter']), P1.keys)).toBe(NO_INPUT);
  });
});

describe('inputFromGamepad', () => {
  it('maps d-pad and face buttons', () => {
    expect(inputFromGamepad(fakePad([14, 0, 2]), P1.gamepad)).toBe(
      inputOf(Button.Left, Button.Up, Button.Hit),
    );
  });

  it('reads the stick past the threshold only', () => {
    expect(inputFromGamepad(fakePad([], [0.3, 0]), P1.gamepad)).toBe(NO_INPUT);
    expect(inputFromGamepad(fakePad([], [0.8, 0]), P1.gamepad)).toBe(Button.Right);
    expect(inputFromGamepad(fakePad([], [-0.8, 0.9]), P1.gamepad)).toBe(
      inputOf(Button.Left, Button.Down),
    );
  });

  it('treats missing buttons and axes as released', () => {
    expect(inputFromGamepad({ buttons: [], axes: [] }, P1.gamepad)).toBe(NO_INPUT);
  });
});
