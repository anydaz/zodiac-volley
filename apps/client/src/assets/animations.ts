/**
 * Animation names = Aseprite tag names (docs/guidelines/art.md). Mirrors `tags` in
 * tools/aseprite/spec.json; animations.test.ts fails if the two drift apart.
 */
export const ANIMATIONS = [
  { name: 'idle', loop: true },
  { name: 'run', loop: true },
  { name: 'jump', loop: false },
  { name: 'spike', loop: false },
  { name: 'dive-forward', loop: false },
  { name: 'dive-back', loop: false },
  { name: 'skill', loop: false },
  { name: 'win', loop: true },
  { name: 'lose', loop: true },
  // Optional (spec.json): only the Rooster has it. Sheets without it show `idle` instead.
  { name: 'perch', loop: true, fallback: 'idle' },
  // Optional: only the Monkey has it (a lower body of its Hair Clone tower).
  { name: 'brace', loop: true, fallback: 'idle' },
  // Optional: only the Dog has it (trotting with the ball in its mouth, Fetch!).
  { name: 'carry', loop: true, fallback: 'run' },
] as const;

export type AnimationName = (typeof ANIMATIONS)[number]['name'];

export const ANIMATION_NAMES: readonly AnimationName[] = ANIMATIONS.map((a) => a.name);

/** What a sheet without this (optional) animation shows instead, if it may be missing. */
export function fallbackOf(name: AnimationName): AnimationName | undefined {
  const animation = ANIMATIONS.find((a) => a.name === name);
  return animation && 'fallback' in animation ? animation.fallback : undefined;
}

/** Whether an animation repeats (idle) or plays once and holds its last frame (spike). */
export function isLooping(name: AnimationName): boolean {
  return ANIMATIONS.some((a) => a.name === name && a.loop);
}

/** Sprite frame layout shared by every character (spec.json `frame`, `anchor`, `scale`). */
export const SPRITE_FRAME_PX = 64;
export const SPRITE_ANCHOR = { x: 32 / 64, y: 60 / 64 } as const;
/** World px per art px: sprites are drawn at 2× (art.md → Scale and frame). */
export const SPRITE_SCALE = 2;
