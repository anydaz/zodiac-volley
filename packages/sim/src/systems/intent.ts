import { Button, horizontalOf, isHeld, justPressed, type InputFrame } from '../input.ts';

/** What a player is trying to do this frame, decoded from held buttons and last frame's. */
export type Intent = {
  readonly x: -1 | 0 | 1;
  /** Held: keeps jumping on landing while held, like the prototype. */
  readonly up: boolean;
  readonly down: boolean;
  readonly hitPressed: boolean;
  readonly skillPressed: boolean;
};

export const NO_INTENT: Intent = {
  x: 0,
  up: false,
  down: false,
  hitPressed: false,
  skillPressed: false,
};

/** Decodes this frame's buttons; presses are edges against `prevInput`. */
export function intentOf(input: InputFrame, prevInput: InputFrame): Intent {
  return {
    x: horizontalOf(input),
    up: isHeld(input, Button.Up),
    down: isHeld(input, Button.Down),
    hitPressed: justPressed(input, prevInput, Button.Hit),
    skillPressed: justPressed(input, prevInput, Button.Skill),
  };
}
