import { NO_INPUT, type InputFrame } from '@zodiac/sim';

import {
  ACTION_BUTTON,
  ACTIONS,
  type GamepadBindings,
  type GamepadControl,
  type KeyBindings,
} from './bindings';

/** The parts of a `Gamepad` we read (also easy to fake in tests). */
export type GamepadLike = {
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
};

/** How far a stick must lean to count as a direction. */
export const AXIS_THRESHOLD = 0.5;

/** Buttons held, from the keys held and one player's key bindings. */
export function inputFromKeys(held: ReadonlySet<string>, keys: KeyBindings): InputFrame {
  let input = NO_INPUT;
  for (const action of ACTIONS) {
    if (keys[action].some((code) => held.has(code))) input |= ACTION_BUTTON[action];
  }
  return input;
}

const isActive = (pad: GamepadLike, control: GamepadControl): boolean =>
  control.kind === 'button'
    ? (pad.buttons[control.index]?.pressed ?? false)
    : (pad.axes[control.index] ?? 0) * control.dir >= AXIS_THRESHOLD;

/** Buttons held on one gamepad, through one player's gamepad bindings. */
export function inputFromGamepad(pad: GamepadLike, bindings: GamepadBindings): InputFrame {
  let input = NO_INPUT;
  for (const action of ACTIONS) {
    if (bindings[action].some((control) => isActive(pad, control))) input |= ACTION_BUTTON[action];
  }
  return input;
}
