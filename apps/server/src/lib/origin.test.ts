import { describe, expect, it } from 'vitest';

import { isOriginAllowed } from './origin.ts';

const allowed = ['https://zodiac.example', 'http://localhost:5173'];

describe('isOriginAllowed', () => {
  it('lets listed browser origins in', () => {
    expect(isOriginAllowed('https://zodiac.example', allowed)).toBe(true);
    expect(isOriginAllowed('http://localhost:5173', allowed)).toBe(true);
  });

  it('turns away other sites, including look-alikes', () => {
    expect(isOriginAllowed('https://evil.example', allowed)).toBe(false);
    expect(isOriginAllowed('https://zodiac.example.evil.example', allowed)).toBe(false);
    expect(isOriginAllowed('http://zodiac.example', allowed)).toBe(false);
    expect(isOriginAllowed('null', allowed)).toBe(false);
  });

  it('lets non-browser clients without an Origin header in', () => {
    expect(isOriginAllowed(null, allowed)).toBe(true);
    expect(isOriginAllowed('', allowed)).toBe(true);
  });

  it('matches one subdomain label for a *. entry', () => {
    const previews = ['https://*.zodiac.pages.dev'];
    expect(isOriginAllowed('https://pr-12.zodiac.pages.dev', previews)).toBe(true);
    expect(isOriginAllowed('https://3f9a1c2e.zodiac.pages.dev', previews)).toBe(true);
    expect(isOriginAllowed('https://zodiac.pages.dev', previews)).toBe(false);
    expect(isOriginAllowed('https://a.b.zodiac.pages.dev', previews)).toBe(false);
    expect(isOriginAllowed('http://pr-12.zodiac.pages.dev', previews)).toBe(false);
    expect(isOriginAllowed('https://evil.example/.zodiac.pages.dev', previews)).toBe(false);
    expect(isOriginAllowed('https://evilzodiac.pages.dev', previews)).toBe(false);
  });

  it('allows anything with a wildcard', () => {
    expect(isOriginAllowed('https://anything.example', ['*'])).toBe(true);
  });
});
