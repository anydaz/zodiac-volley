/** The parts of tools/aseprite/spec.json and characters.json the lint relies on. */
/** `optional`: only some animals have it (a skill pose); when present, its frame count is checked. */
export type TagSpec = { name: string; frames: [number, number]; optional: boolean };

export type ArtSpec = {
  frame: { width: number; height: number };
  tags: TagSpec[];
  sharedColors: Record<string, string>;
  guideColor: string;
};

export type CharacterArt = {
  id: string;
  /** Size stat: must match the sim roster, or the hitbox guide drawn for the art is wrong. */
  size: number;
  palette: Record<string, string[]>;
  /** Art made ahead of the sim roster: no sim entry to check the size against yet. */
  artOnly?: boolean;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringRecord = (v: unknown): v is Record<string, string> =>
  isRecord(v) && Object.values(v).every((x) => typeof x === 'string');

/** Validates spec.json just enough to lint against it; throws on a malformed spec. */
export function parseArtSpec(data: unknown): ArtSpec {
  if (!isRecord(data) || !isRecord(data.frame) || !Array.isArray(data.tags)) {
    throw new Error('spec.json: missing frame or tags');
  }
  const { width, height } = data.frame;
  if (typeof width !== 'number' || typeof height !== 'number') {
    throw new Error('spec.json: frame.width/height must be numbers');
  }
  const tags = data.tags.map((t: unknown, i): TagSpec => {
    if (
      !isRecord(t) ||
      typeof t.name !== 'string' ||
      !Array.isArray(t.frames) ||
      typeof t.frames[0] !== 'number' ||
      typeof t.frames[1] !== 'number'
    ) {
      throw new Error(`spec.json: tags[${i}] needs name and frames [min, max]`);
    }
    if (t.optional !== undefined && typeof t.optional !== 'boolean') {
      throw new Error(`spec.json: tags[${i}].optional must be true or false`);
    }
    return { name: t.name, frames: [t.frames[0], t.frames[1]], optional: t.optional === true };
  });
  if (!isStringRecord(data.sharedColors) || typeof data.guideColor !== 'string') {
    throw new Error('spec.json: sharedColors and guideColor must be hex strings');
  }
  return {
    frame: { width, height },
    tags,
    sharedColors: data.sharedColors,
    guideColor: data.guideColor,
  };
}

/** Validates characters.json; throws on malformed entries. */
export function parseCharacters(data: unknown): CharacterArt[] {
  if (!isRecord(data) || !Array.isArray(data.characters)) {
    throw new Error('characters.json: missing characters array');
  }
  return data.characters.map((c: unknown, i): CharacterArt => {
    if (
      !isRecord(c) ||
      typeof c.id !== 'string' ||
      typeof c.size !== 'number' ||
      !isRecord(c.palette)
    ) {
      throw new Error(`characters.json: characters[${i}] needs id, size and palette`);
    }
    const palette: Record<string, string[]> = {};
    for (const [slot, ramp] of Object.entries(c.palette)) {
      if (!Array.isArray(ramp) || !ramp.every((x) => typeof x === 'string')) {
        throw new Error(`characters.json: ${c.id}.palette.${slot} must be a list of hex colours`);
      }
      palette[slot] = ramp;
    }
    if (c.artOnly !== undefined && typeof c.artOnly !== 'boolean') {
      throw new Error(`characters.json: ${c.id}.artOnly must be true or false`);
    }
    return { id: c.id, size: c.size, palette, artOnly: c.artOnly === true };
  });
}
