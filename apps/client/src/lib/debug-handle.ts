import type { SimState } from '@zodiac/sim';

/** What e2e tests and the console can read: `window.__zv` (like the prototype's). */
export type DebugHandle = {
  readonly screen: string;
  /** The running match, or `null` on menus. */
  readonly state: SimState | null;
  /** Online status and room, as the online screens see them. */
  readonly online: object;
};

/** True in `vite dev` and in the e2e build; production builds drop the handle entirely. */
export const HAS_DEBUG_HANDLE = import.meta.env.DEV || import.meta.env.MODE === 'e2e';

/** Exposes `handle` as `window.__zv` (dev and e2e builds only). */
export function exposeDebugHandle(handle: DebugHandle): void {
  if (HAS_DEBUG_HANDLE) Object.assign(window, { __zv: handle });
}
