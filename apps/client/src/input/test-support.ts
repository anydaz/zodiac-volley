import type { GamepadLike } from './read-input';

/** A standard-mapping pad with these buttons pressed and these axes. */
export function fakePad(
  pressed: readonly number[] = [],
  axes: readonly number[] = [],
): GamepadLike {
  return {
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
    axes: [0, 0, 0, 0].map((v, i) => axes[i] ?? v),
  };
}
