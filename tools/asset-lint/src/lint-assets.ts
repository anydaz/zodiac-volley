import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PNG } from 'pngjs';

import { lintSheet } from './lint-sheet.ts';
import { parseArtSpec, parseCharacters } from './spec.ts';

export type AssetPaths = {
  specFile: string;
  charactersFile: string;
  /** .aseprite sources (art/characters). */
  sourceDir: string;
  /** Exported <id>.png + <id>.json (apps/client/src/assets/sprites). */
  exportDir: string;
};

const ids = (dir: string, ext: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(ext))
        .map((f) => f.slice(0, -ext.length))
        .sort()
    : [];

/** Lints every character export. Returns problems as "<id>: message". */
export function lintAssets(paths: AssetPaths): string[] {
  const spec = parseArtSpec(JSON.parse(readFileSync(paths.specFile, 'utf8')));
  const characters = parseCharacters(JSON.parse(readFileSync(paths.charactersFile, 'utf8')));
  const sources = ids(paths.sourceDir, '.aseprite');
  const exports = ids(paths.exportDir, '.json');
  const problems: string[] = [];

  for (const id of sources) {
    if (!exports.includes(id))
      problems.push(`${id}: has a .aseprite source but no export (run export.sh ${id})`);
  }
  for (const id of exports) {
    if (!sources.includes(id))
      problems.push(`${id}: exported sheet has no .aseprite source in art/characters`);
    const character = characters.find((c) => c.id === id);
    if (!character) {
      problems.push(`${id}: not in characters.json`);
      continue;
    }
    const pngPath = join(paths.exportDir, `${id}.png`);
    if (!existsSync(pngPath)) {
      problems.push(`${id}: ${id}.json has no matching ${id}.png`);
      continue;
    }
    const json: unknown = JSON.parse(readFileSync(join(paths.exportDir, `${id}.json`), 'utf8'));
    const png = PNG.sync.read(readFileSync(pngPath));
    const image = { width: png.width, height: png.height, data: new Uint8Array(png.data) };
    for (const p of lintSheet(id, json, image, spec, character)) problems.push(`${id}: ${p}`);
  }
  return problems;
}
