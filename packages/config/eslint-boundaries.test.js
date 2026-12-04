import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: fileURLToPath(new URL('../..', import.meta.url)) });

/** Rule ids reported for `code` as if it were saved at `filePath` (repo-relative). */
async function violations(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? m.message);
}

const SIM = 'packages/sim/src/example.ts';
const NETCODE = 'packages/netcode/src/example.ts';

describe('determinism rules in sim and netcode', () => {
  it.each([
    ['Math.random', 'export const x = Math.random();\n', 'no-restricted-properties'],
    ['Math.sin', 'export const x = Math.sin(1);\n', 'no-restricted-properties'],
    ['Math.atan2', 'export const x = Math.atan2(1, 2);\n', 'no-restricted-properties'],
    ['Math.hypot', 'export const x = Math.hypot(3, 4);\n', 'no-restricted-properties'],
    ['Math.pow', 'export const x = Math.pow(2, 3);\n', 'no-restricted-properties'],
    ['**', 'export const x = (n: number) => n ** 2;\n', 'no-restricted-syntax'],
    ['Date', 'export const x = Date.now();\n', 'no-restricted-globals'],
    ['performance', 'export const x = performance.now();\n', 'no-restricted-globals'],
    ['window', 'export const x = window.innerWidth;\n', 'no-restricted-globals'],
    ['document', 'export const x = document.title;\n', 'no-restricted-globals'],
    ['setTimeout', 'setTimeout(() => undefined, 1);\n', 'no-restricted-globals'],
    ['process', 'export const x = process.env;\n', 'no-restricted-globals'],
    ['sort()', 'export const x = [3, 1].sort();\n', 'no-restricted-syntax'],
    ['for…in', 'for (const k in {}) void k;\n', 'no-restricted-syntax'],
    ['Object.keys', 'export const x = Object.keys({});\n', 'no-restricted-properties'],
  ])('rejects %s', async (_name, code, rule) => {
    expect(await violations(SIM, code)).toContain(rule);
    expect(await violations(NETCODE, code)).toContain(rule);
  });

  it('allows exact maths', async () => {
    const code =
      'export const len = (x: number, y: number) => Math.sqrt(x * x + y * y);\n' +
      'export const c = Math.min(Math.max(Math.abs(-1), 0), Math.floor(2.5));\n' +
      'export const s = [3, 1].sort((a, b) => a - b);\n';
    expect(await violations(SIM, code)).toEqual([]);
  });

  it('applies the same rules to tests', async () => {
    const code = "import { it } from 'vitest';\n\nit('x', () => Math.random());\n";
    expect(await violations('packages/sim/src/example.test.ts', code)).toEqual([
      'no-restricted-properties',
    ]);
  });

  it('leaves client code alone', async () => {
    const code = 'export const x = Math.random() + Date.now() + Math.sin(1);\n';
    expect(await violations('apps/client/src/example.ts', code)).toEqual([]);
  });
});

describe('package boundaries', () => {
  it.each([
    [SIM, "import { x } from '@zodiac/protocol';"],
    [SIM, "import { x } from '@zodiac/netcode';"],
    [SIM, "import { readFile } from 'node:fs';"],
    [SIM, "import { describe } from 'vitest';"],
    [SIM, "import { x } from '../../netcode/src/index.ts';"],
    [NETCODE, "import { x } from '@zodiac/protocol';"],
    [NETCODE, "import { x } from 'colyseus.js';"],
    ['packages/protocol/src/example.ts', "import { x } from '@zodiac/server';"],
    ['apps/client/src/example.ts', "import { x } from '@zodiac/server';"],
    ['apps/client/src/example.ts', "import { x } from '../../server/src/main.ts';"],
    ['apps/server/src/example.ts', "import { x } from '@zodiac/netcode';"],
    ['apps/server/src/example.ts', "import { x } from '@zodiac/client';"],
  ])('%s rejects: %s', async (filePath, line) => {
    const rules = await violations(filePath, `${line}\n\nexport const y = x;\n`);
    expect(rules.some((r) => /restricted-imports|cross-package/.test(r))).toBe(true);
  });

  it.each([
    [SIM, "import { x } from './math.ts';"],
    [SIM, "import { x } from '../types.ts';"],
    ['packages/sim/src/example.test.ts', "import { x } from 'vitest';"],
    [NETCODE, "import { x } from '@zodiac/sim';"],
    ['packages/protocol/src/example.ts', "import { x } from 'zod';"],
    ['apps/server/src/example.ts', "import { x } from '@zodiac/sim';"],
    ['apps/server/src/example.ts', "import { x } from '@zodiac/protocol';"],
    ['apps/client/src/example.ts', "import { x } from '@zodiac/netcode';"],
    [
      'apps/client/src/assets/example.ts',
      "import { x } from '../../../../tools/aseprite/spec.json';",
    ],
  ])('%s allows: %s', async (filePath, line) => {
    expect(await violations(filePath, `${line}\n\nexport const y = x;\n`)).toEqual([]);
  });

  it('lets sim tooling outside src/ use Node, but not sim code', async () => {
    const code = "import { writeFileSync } from 'node:fs';\n\nexport const w = writeFileSync;\n";
    expect(await violations('packages/sim/scripts/record.ts', code)).toEqual([]);
    expect(await violations('packages/sim/src/record.ts', code)).toContain('no-restricted-imports');
  });

  it('still bans default exports in sim', async () => {
    expect(await violations(SIM, 'export default 1;\n')).toContain('no-restricted-syntax');
  });
});
