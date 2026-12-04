/** The window events the keyboard listens to (a fake in tests). */
export type KeyEventTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

export type Keyboard = {
  /**
   * Keys down for this game frame: the ones held now, plus any tapped and released since the
   * last call. Call once per tick; a tap shorter than a frame still counts for one frame
   * (the sim only sees held buttons, P1.5).
   */
  latch: () => ReadonlySet<string>;
  /** Keys whose browser default (scrolling, button clicks) is blocked; `null` = block none. */
  capture: (codes: ReadonlySet<string> | null) => void;
  destroy: () => void;
};

/** Tracks held keys by `KeyboardEvent.code`, layout-independent. */
export function createKeyboard(target: KeyEventTarget = window): Keyboard {
  const held = new Set<string>();
  const tapped = new Set<string>();
  const frame = new Set<string>();
  let captured: ReadonlySet<string> | null = null;

  const onDown = (e: KeyboardEvent): void => {
    if (captured?.has(e.code)) e.preventDefault();
    held.add(e.code);
    tapped.add(e.code);
  };
  const onUp = (e: KeyboardEvent): void => {
    if (captured?.has(e.code)) e.preventDefault();
    held.delete(e.code);
  };
  // Keyups that happen while the window is unfocused never arrive: forget everything.
  const onBlur = (): void => {
    held.clear();
    tapped.clear();
  };

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  return {
    latch: () => {
      frame.clear();
      for (const code of held) frame.add(code);
      for (const code of tapped) frame.add(code);
      tapped.clear();
      return frame;
    },
    capture: (codes) => {
      captured = codes;
    },
    destroy: () => {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
