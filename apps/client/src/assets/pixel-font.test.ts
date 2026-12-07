import { CHARACTER_IDS } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { matchText } from '../ui/strings';
import fontData from './hud/font.json';
import { glyphRun, layoutRun, parseFontLayout } from './pixel-font';

const layout = parseFontLayout(fontData as unknown);

describe('pixel font', () => {
  it('reads one cell per glyph slice', () => {
    expect(layout.cells.get('A')).toMatchObject({ h: layout.cellHeight });
    expect(layout.outlineOffsetY).toBeGreaterThan(0);
  });

  it('has a glyph for every character of the match text', () => {
    const strings = [true, false].flatMap((isVsCpu) => {
      const t = matchText(isVsCpu);
      return [
        t.firstTo(15),
        t.ready,
        t.pointScored(0),
        t.pointScored(1),
        t.skillReady,
        t.skillArmed,
        t.seconds('0.6'),
        t.petrified,
        t.windBanner(1, 3),
        t.windBanner(-1, 3),
        ...CHARACTER_IDS.flatMap((id) => [
          `${t.skillName(id)} · 12s`,
          t.skillShout(id),
          t.plowBanner(id, 4),
        ]),
      ];
    });
    const missing = new Set(strings.flatMap((s) => [...s].filter((ch) => !layout.cells.has(ch))));
    expect([...missing]).toEqual([]);
  });

  it('draws unknown characters as ?', () => {
    expect(glyphRun('a€', (ch) => ch !== '€')).toEqual([
      { ch: 'a', known: true },
      { ch: '?', known: false },
    ]);
  });

  it('keeps glyphs 1 px apart, sharing the outline column', () => {
    // 5 px glyph + 2 px margin = 7 px cells.
    expect(layoutRun([7, 7, 5])).toEqual({ xs: [0, 6, 12], width: 17 });
    expect(layoutRun([])).toEqual({ xs: [], width: 0 });
  });

  it('rejects an export without slices', () => {
    expect(() => parseFontLayout({ meta: {} })).toThrow(/slices/);
  });
});
