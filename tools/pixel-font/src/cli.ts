import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { PNG } from 'pngjs';

import { buildFont } from './build-font.ts';
import { glyphShape, parseCells } from './glyphs.ts';

// Run by tools/aseprite/export-hud.sh after the font export.
const hud = fileURLToPath(new URL('../../../apps/client/src/assets/hud/', import.meta.url));

const cells = parseCells(JSON.parse(readFileSync(`${hud}font.json`, 'utf8')));
const png = PNG.sync.read(readFileSync(`${hud}font.png`));
const isLit = (x: number, y: number): boolean => (png.data[(y * png.width + x) * 4 + 3] ?? 0) > 0;
const shapes = cells.map((cell) => glyphShape(cell, isLit));

writeFileSync(`${hud}pixel-font.otf`, Buffer.from(buildFont(shapes, 'Zodiac Pixel')));
console.log(`built pixel-font.otf (${shapes.length} glyphs)`);
