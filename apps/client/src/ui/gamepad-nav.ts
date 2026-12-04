import { moveFocus } from './focus';

/** The parts of a `Gamepad` menus read. */
export type PadLike = {
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
};

// Standard mapping.
const A = 0;
const B = 1;
const UP = 12;
const DOWN = 13;
const LEFT = 14;
const RIGHT = 15;
const STICK_THRESHOLD = 0.6;

type NavKey = 'prev' | 'next' | 'left' | 'right' | 'confirm' | 'back';

function navKeysOf(pad: PadLike): Set<NavKey> {
  const pressed = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  const keys = new Set<NavKey>();
  if (pressed(UP) || y <= -STICK_THRESHOLD) keys.add('prev');
  if (pressed(DOWN) || y >= STICK_THRESHOLD) keys.add('next');
  if (pressed(LEFT) || x <= -STICK_THRESHOLD) keys.add('left');
  if (pressed(RIGHT) || x >= STICK_THRESHOLD) keys.add('right');
  if (pressed(A)) keys.add('confirm');
  if (pressed(B)) keys.add('back');
  return keys;
}

export type GamepadNav = {
  /**
   * Once per tick on menu screens: d-pad / stick move focus, A activates, B goes back.
   * Acts on presses only, so holding a direction moves once.
   */
  poll: (pads: readonly PadLike[], root: ParentNode, onBack: () => void) => void;
  /** Forget held buttons (after a screen change, a held A must not click the new screen). */
  reset: () => void;
};

export function createGamepadNav(): GamepadNav {
  let held = new Set<NavKey>(['confirm', 'back', 'prev', 'next', 'left', 'right']);
  return {
    poll: (pads, root, onBack) => {
      const now = new Set<NavKey>();
      for (const pad of pads) for (const key of navKeysOf(pad)) now.add(key);
      const pressed = (key: NavKey): boolean => now.has(key) && !held.has(key);
      held = now;

      const active = document.activeElement;
      const isSlider = active instanceof HTMLInputElement && active.type === 'range';
      if (pressed('prev')) moveFocus(root, -1);
      if (pressed('next')) moveFocus(root, 1);
      if (isSlider && (pressed('left') || pressed('right'))) {
        if (pressed('left')) active.stepDown();
        else active.stepUp();
        active.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        if (pressed('left')) moveFocus(root, -1);
        if (pressed('right')) moveFocus(root, 1);
      }
      if (pressed('confirm') && active instanceof HTMLElement) active.click();
      if (pressed('back')) onBack();
    },
    reset: () => {
      held = new Set(['confirm', 'back', 'prev', 'next', 'left', 'right']);
    },
  };
}
