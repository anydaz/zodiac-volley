import { fileURLToPath } from 'node:url';

import { lintAssets } from './lint-assets.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

const problems = lintAssets({
  specFile: `${root}tools/aseprite/spec.json`,
  charactersFile: `${root}tools/aseprite/characters.json`,
  sourceDir: `${root}art/characters`,
  exportDir: `${root}apps/client/src/assets/sprites`,
});

if (problems.length > 0) {
  console.error(`Asset lint: ${problems.length} problem(s)\n`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  console.error('\nSee docs/guidelines/art.md.');
  process.exit(1);
}
console.log('Asset lint: all sprite exports match the art spec.');
