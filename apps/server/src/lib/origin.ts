/**
 * Whether a request from `origin` may open a socket or call matchmaking. Browsers always send
 * `Origin`, so this stops other websites from using the server through a visitor's browser.
 * Requests without one (bots, tests, curl) pass: they could fake any origin anyway, and abuse
 * from them is handled by rate limits (P4.8).
 */
export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (origin === null || origin === '') return true;
  return allowed.some(
    (entry) => entry === '*' || entry === origin || matchesWildcard(entry, origin),
  );
}

/** One DNS label: what `*` stands for in `https://*.example.com`. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/**
 * `https://*.example.com` matches `https://pr-12.example.com` (one label, same scheme and
 * port), not `https://example.com` or `https://a.b.example.com`. Cloudflare Pages previews
 * get a subdomain each, so staging lists them this way.
 */
function matchesWildcard(entry: string, origin: string): boolean {
  const star = entry.indexOf('://*.');
  if (star === -1) return false;
  const scheme = entry.slice(0, star + 3);
  const suffix = entry.slice(star + 4);
  if (!origin.startsWith(scheme) || !origin.endsWith(suffix)) return false;
  return LABEL.test(origin.slice(scheme.length, origin.length - suffix.length));
}
