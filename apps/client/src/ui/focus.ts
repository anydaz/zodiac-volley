/** Elements that keyboard and gamepad focus can land on, in DOM order. */
export const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [tabindex="0"]';

/** Svelte action: focus the node when it mounts (a screen's default choice). */
export function autofocus(node: HTMLElement): void {
  // After the screen is in the DOM, so a keydown that opened it can't also activate it.
  queueMicrotask(() => node.focus({ preventScroll: true }));
}

/** Moves focus to the previous (-1) or next (1) focusable element inside `root`, wrapping. */
export function moveFocus(root: ParentNode, dir: -1 | 1): void {
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
  if (items.length === 0) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  const next =
    current === -1
      ? dir === 1
        ? 0
        : items.length - 1
      : (current + dir + items.length) % items.length;
  items[next]?.focus({ preventScroll: true });
}
