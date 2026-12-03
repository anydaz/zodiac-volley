/** Shape of an Aseprite `--format json-hash --list-tags` export (only the parts we use). */
export type AsepriteRect = { x: number; y: number; w: number; h: number };
export type AsepriteFrame = { frame: AsepriteRect; duration: number };
export type AsepriteTag = { name: string; from: number; to: number };
export type AsepriteSheet = {
  /** Frames in export order; index = Aseprite frame number (0-based). */
  frames: readonly (AsepriteFrame & { key: string })[];
  tags: readonly AsepriteTag[];
};

export type TagFrame = { key: string; durationMs: number };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseRect(v: unknown, where: string): AsepriteRect {
  if (!isRecord(v) || !isNumber(v.x) || !isNumber(v.y) || !isNumber(v.w) || !isNumber(v.h)) {
    throw new Error(`${where}: expected {x, y, w, h}`);
  }
  return { x: v.x, y: v.y, w: v.w, h: v.h };
}

/** Validates an Aseprite JSON export. Throws with the offending path on bad data. */
export function parseAsepriteSheet(data: unknown, source = 'sheet'): AsepriteSheet {
  if (!isRecord(data) || !isRecord(data.frames) || !isRecord(data.meta)) {
    throw new Error(`${source}: not an Aseprite json-hash export (frames/meta missing)`);
  }
  const frames = Object.entries(data.frames).map(([key, f]) => {
    if (!isRecord(f) || !isNumber(f.duration)) {
      throw new Error(`${source}: frame "${key}" has no duration`);
    }
    return { key, frame: parseRect(f.frame, `${source}: frame "${key}"`), duration: f.duration };
  });
  const rawTags = data.meta.frameTags;
  if (!Array.isArray(rawTags)) {
    throw new Error(`${source}: meta.frameTags missing (export with --list-tags)`);
  }
  const tags = rawTags.map((t: unknown, i) => {
    if (!isRecord(t) || typeof t.name !== 'string' || !isNumber(t.from) || !isNumber(t.to)) {
      throw new Error(`${source}: frameTags[${i}] needs name, from, to`);
    }
    if (t.from < 0 || t.to >= frames.length || t.from > t.to) {
      throw new Error(`${source}: tag "${t.name}" range ${t.from}–${t.to} is out of bounds`);
    }
    return { name: t.name, from: t.from, to: t.to };
  });
  return { frames, tags };
}

/** Frames of one tag in play order, with their durations. */
export function tagFrames(sheet: AsepriteSheet, tagName: string): TagFrame[] {
  const tag = sheet.tags.find((t) => t.name === tagName);
  if (!tag)
    throw new Error(`no tag "${tagName}" (has: ${sheet.tags.map((t) => t.name).join(', ')})`);
  return sheet.frames
    .slice(tag.from, tag.to + 1)
    .map((f) => ({ key: f.key, durationMs: f.duration }));
}
