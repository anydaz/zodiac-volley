import type { ArtSpec, CharacterArt } from './spec.ts';

/** Decoded RGBA image (pngjs layout: 4 bytes per pixel, row-major). */
export type RgbaImage = { width: number; height: number; data: Uint8Array };

type Rect = { x: number; y: number; w: number; h: number };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const toHex = (r: number, g: number, b: number): string =>
  '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');

/** Hex colours a character may use: shared colours plus every ramp in its palette. */
export function allowedColours(spec: ArtSpec, character: CharacterArt): Set<string> {
  const colours = new Set(Object.values(spec.sharedColors).map((c) => c.toLowerCase()));
  for (const ramp of Object.values(character.palette)) {
    for (const c of ramp) colours.add(c.toLowerCase());
  }
  return colours;
}

/**
 * Checks one character's Aseprite export (JSON + decoded PNG) against the art spec.
 * Returns human-readable problems; an empty list means the sheet is fine.
 */
export function lintSheet(
  id: string,
  json: unknown,
  image: RgbaImage,
  spec: ArtSpec,
  character: CharacterArt,
): string[] {
  const problems: string[] = [];
  if (!isRecord(json) || !isRecord(json.frames) || !isRecord(json.meta)) {
    return [`${id}.json is not an Aseprite json-hash export`];
  }

  // Frames: size and duration.
  const frames: { key: string; rect: Rect }[] = [];
  for (const [key, f] of Object.entries(json.frames)) {
    const rect = isRecord(f) && isRecord(f.frame) ? f.frame : undefined;
    if (
      !rect ||
      typeof rect.x !== 'number' ||
      typeof rect.y !== 'number' ||
      typeof rect.w !== 'number' ||
      typeof rect.h !== 'number'
    ) {
      problems.push(`frame ${key}: missing frame rectangle`);
      continue;
    }
    if (rect.w !== spec.frame.width || rect.h !== spec.frame.height) {
      problems.push(
        `frame ${key}: ${rect.w}×${rect.h}, expected ${spec.frame.width}×${spec.frame.height} (export without --trim)`,
      );
    }
    if (!isRecord(f) || typeof f.duration !== 'number' || f.duration <= 0) {
      problems.push(`frame ${key}: duration must be > 0 ms`);
    }
    frames.push({ key, rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } });
  }

  // Tags: every required tag, frame counts within range (optional ones too), nothing unknown.
  const rawTags = Array.isArray(json.meta.frameTags) ? json.meta.frameTags : null;
  if (!rawTags) {
    problems.push('meta.frameTags missing (export with --list-tags)');
  } else {
    const found = new Map<string, number>();
    for (const t of rawTags) {
      if (
        isRecord(t) &&
        typeof t.name === 'string' &&
        typeof t.from === 'number' &&
        typeof t.to === 'number'
      ) {
        found.set(t.name, t.to - t.from + 1);
      }
    }
    for (const tag of spec.tags) {
      const count = found.get(tag.name);
      const [min, max] = tag.frames;
      if (count === undefined) {
        if (!tag.optional) problems.push(`missing tag "${tag.name}"`);
      } else if (count < min || count > max) {
        const range = min === max ? `${min}` : `${min}–${max}`;
        problems.push(`tag "${tag.name}" has ${count} frames, expected ${range}`);
      }
    }
    const known = new Set(spec.tags.map((t) => t.name));
    for (const name of found.keys()) {
      if (!known.has(name)) problems.push(`unknown tag "${name}" (not in spec.json; typo?)`);
    }
  }

  // Colours: only palette colours; the guide colour must never be exported.
  const allowed = allowedColours(spec, character);
  const guide = spec.guideColor.toLowerCase();
  const offenders = new Map<string, { count: number; firstFrame: string }>();
  for (const { key, rect } of frames) {
    if (rect.x + rect.w > image.width || rect.y + rect.h > image.height) {
      problems.push(`frame ${key}: rectangle lies outside the PNG`);
      continue;
    }
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const i = (y * image.width + x) * 4;
        const alpha = image.data[i + 3] ?? 0;
        if (alpha === 0) continue;
        const hex = toHex(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
        if (alpha === 255 && allowed.has(hex)) continue;
        const label = alpha === 255 ? hex : `${hex} at ${Math.round((alpha / 255) * 100)}% alpha`;
        const entry = offenders.get(label) ?? { count: 0, firstFrame: key };
        entry.count++;
        offenders.set(label, entry);
      }
    }
  }
  for (const [label, { count, firstFrame }] of offenders) {
    const what = label.startsWith(guide)
      ? `guide colour ${label} drawn outside the guide layer`
      : `colour ${label} is not in the ${id} palette`;
    problems.push(`${what} (${count} px, first in ${firstFrame})`);
  }

  return problems;
}
