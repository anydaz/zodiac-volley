import { describe, expect, it } from 'vitest';

import { lintCharacterSizes } from './lint-assets.ts';

describe('lintCharacterSizes', () => {
  it('accepts art whose size matches the sim roster', () => {
    expect(
      lintCharacterSizes([
        { id: 'ox', size: 5, palette: {} },
        { id: 'snake', size: 3, palette: {} },
      ]),
    ).toEqual([]);
  });

  it('flags a size that disagrees with the sim, and animals the sim does not know', () => {
    const problems = lintCharacterSizes([
      { id: 'ox', size: 4, palette: {} },
      { id: 'cat', size: 2, palette: {} },
    ]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^ox: characters\.json size 4 ≠ sim size 5/);
    expect(problems[1]).toMatch(/^cat: .*not in the sim roster/);
  });

  it('accepts artOnly animals the sim does not know yet, and flags the flag on roster animals', () => {
    expect(lintCharacterSizes([{ id: 'cat', size: 2, palette: {}, artOnly: true }])).toEqual([]);
    const problems = lintCharacterSizes([{ id: 'ox', size: 5, palette: {}, artOnly: true }]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^ox: .*marked artOnly/);
  });
});
