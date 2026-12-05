/**
 * Whether a request from `origin` may open a socket or call matchmaking. Browsers always send
 * `Origin`, so this stops other websites from using the server through a visitor's browser.
 * Requests without one (bots, tests, curl) pass: they could fake any origin anyway, and abuse
 * from them is handled by rate limits (P4.8).
 */
export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (origin === null || origin === '') return true;
  return allowed.includes('*') || allowed.includes(origin);
}
