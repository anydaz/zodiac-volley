import { NO_INPUT, type InputFrame } from '@zodiac/sim';

import { soloKeys, type Bindings, type PlayerSlot } from './bindings';
import type { Keyboard } from './keyboard';
import { inputFromGamepad, inputFromKeys, type GamepadLike } from './read-input';

/**
 * `solo`: one human (vs CPU) who may use any key of either player and any gamepad.
 * `versus`: two humans, P1 on their keys and the first pad, P2 on theirs and the second.
 */
export type InputMode = 'solo' | 'versus';

export type LocalInput = {
  /** Reads every device once; call at the start of each tick. */
  poll: () => void;
  /** This tick's held buttons for a local player. */
  read: (slot: PlayerSlot, mode: InputMode) => InputFrame;
};

/** Connected gamepads, in index order (first connected = player 1). */
export function connectedGamepads(): GamepadLike[] {
  if (typeof navigator.getGamepads !== 'function') return [];
  return navigator.getGamepads().filter((pad): pad is Gamepad => pad !== null && pad.connected);
}

/** Combines keyboard and gamepads into one `InputFrame` per local player. */
export function createLocalInput(
  keyboard: Keyboard,
  readGamepads: () => readonly GamepadLike[],
  getBindings: () => Bindings,
): LocalInput {
  let held: ReadonlySet<string> = new Set();
  let pads: readonly GamepadLike[] = [];

  return {
    poll: () => {
      held = keyboard.latch();
      pads = readGamepads();
    },
    read: (slot, mode) => {
      const bindings = getBindings();
      const player = bindings.players[slot];
      if (mode === 'solo') {
        let input = inputFromKeys(held, soloKeys(bindings));
        for (const pad of pads) input |= inputFromGamepad(pad, player.gamepad);
        return input;
      }
      const pad = pads[slot];
      return (
        inputFromKeys(held, player.keys) | (pad ? inputFromGamepad(pad, player.gamepad) : NO_INPUT)
      );
    },
  };
}
