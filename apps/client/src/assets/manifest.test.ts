import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ART_ONLY_SIZES, SPRITE_IDS } from './manifest';

type ArtEntry = { id: string; size: number; artOnly?: boolean };

const characters = (
  JSON.parse(
    readFileSync(new URL('../../../../tools/aseprite/characters.json', import.meta.url), 'utf8'),
  ) as { characters: ArtEntry[] }
).characters;

describe('sprite manifest', () => {
  it('has a sheet for every animal in characters.json', () => {
    expect([...SPRITE_IDS].sort()).toEqual(characters.map((c) => c.id).sort());
  });

  it('lists the art-only animals with their characters.json size', () => {
    const artOnly = Object.fromEntries(
      characters.filter((c) => c.artOnly).map((c) => [c.id, c.size]),
    );
    expect(ART_ONLY_SIZES).toEqual(artOnly);
  });
});
