/**
 * Buttons **held** this frame, one bit each. Clients never send "just pressed": the sim derives
 * edges from the previous frame's input stored in state (P1.5), so prediction and replays work.
 * Six bits, so a frame fits in one byte on the wire.
 */
export type InputFrame = number;

export const Button = {
  Left: 1 << 0,
  Right: 1 << 1,
  Up: 1 << 2,
  Down: 1 << 3,
  Hit: 1 << 4,
  Skill: 1 << 5,
} as const;

export type Button = (typeof Button)[keyof typeof Button];

/** Every button, lowest bit first (fixed order for iteration). */
export const BUTTONS: readonly Button[] = [
  Button.Left,
  Button.Right,
  Button.Up,
  Button.Down,
  Button.Hit,
  Button.Skill,
];

/** No buttons held (also what a petrified or casting player is treated as pressing). */
export const NO_INPUT: InputFrame = 0;

/** Builds an input frame from the buttons held. */
export function inputOf(...buttons: readonly Button[]): InputFrame {
  let input = NO_INPUT;
  for (const button of buttons) input |= button;
  return input;
}

/** True if `button` is held in `input`. */
export function isHeld(input: InputFrame, button: Button): boolean {
  return (input & button) !== 0;
}

/**
 * True on the first frame `button` is held. Derived from the previous frame's input stored in
 * state, never sent by clients, so predicted and replayed inputs give the same presses.
 */
export function justPressed(input: InputFrame, prevInput: InputFrame, button: Button): boolean {
  return isHeld(input, button) && !isHeld(prevInput, button);
}

/** Horizontal intent: -1 left, 1 right, 0 for neither or both. */
export function horizontalOf(input: InputFrame): -1 | 0 | 1 {
  const right = isHeld(input, Button.Right) ? 1 : 0;
  const left = isHeld(input, Button.Left) ? 1 : 0;
  return (right - left) as -1 | 0 | 1;
}
