/**
 * Package boundaries and determinism rules (PLAN P0.5, docs/guidelines/simulation.md).
 *
 * Dependency direction: sim ← netcode ← client; sim ← server; protocol is shared.
 * sim and netcode run inside rollback, so anything that can differ between machines or runs
 * (time, randomness, transcendental maths, the DOM, Node APIs) is banned there.
 */

import { existsSync } from 'node:fs';
import path from 'node:path';

/** Kept here because flat config replaces a rule's options per block instead of merging them. */
export const NO_DEFAULT_EXPORT = {
  selector: 'ExportDefaultDeclaration',
  message: 'Use a named export.',
};

// Shipped code only: tooling outside src/ (e.g. packages/sim/scripts) may use Node.
const SIM = 'packages/sim/src/**/*.ts';
const NETCODE = 'packages/netcode/src/**/*.ts';
const PROTOCOL = 'packages/protocol/src/**/*.ts';
const CLIENT = 'apps/client/**/*.{ts,svelte}';
const SERVER = 'apps/server/**/*.ts';
const TESTS = '**/*.test.ts';

const DETERMINISM =
  'is not deterministic across machines (docs/guidelines/simulation.md → Determinism rules).';

const bannedGlobals = [
  ['Date', 'Use state.frame.'],
  ['performance', 'Use state.frame.'],
  ['setTimeout', 'Count frames in state.'],
  ['setInterval', 'Count frames in state.'],
  ['requestAnimationFrame', 'The caller drives step().'],
  ['queueMicrotask', 'The caller drives step().'],
  ['window', 'Pass data in through InputFrame or MatchConfig.'],
  ['document', 'Pass data in through InputFrame or MatchConfig.'],
  ['navigator', 'Pass data in through InputFrame or MatchConfig.'],
  ['localStorage', 'Pass data in through InputFrame or MatchConfig.'],
  ['process', 'Pass data in through MatchConfig or NetConfig.'],
  ['crypto', 'Use the seeded PRNG in state.rng.'],
].map(([name, fix]) => ({ name, message: `${name} ${DETERMINISM} ${fix}` }));

// Math.sqrt, abs, min, max, floor, ceil, round, trunc, sign, imul are exact and allowed.
const bannedMath = [
  'random',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
].map((property) => ({
  object: 'Math',
  property,
  message:
    property === 'random'
      ? `Math.random ${DETERMINISM} Use the seeded PRNG in state.rng.`
      : `Math.${property} ${DETERMINISM} Use + - * /, Math.sqrt or a lookup table in math.ts.`,
}));

const determinismSyntax = [
  NO_DEFAULT_EXPORT,
  {
    selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
    message: `** ${DETERMINISM} Multiply explicitly or use a lookup table in math.ts.`,
  },
  {
    selector: "CallExpression[callee.property.name='sort'][arguments.length=0]",
    message: 'sort() needs an explicit comparator that never returns 0 for different items.',
  },
  {
    selector: 'ForInStatement',
    message: 'Iterate arrays with a fixed order, not object keys.',
  },
];

const bannedObjectIteration = ['keys', 'values', 'entries'].map((property) => ({
  object: 'Object',
  property,
  message: 'Iterate arrays with a fixed order, not object keys.',
}));

/** Allows only the listed bare specifiers (plus relative imports, and vitest in tests). */
function onlyImports(packageName, allowed, isTest) {
  const allow = [...allowed, ...(isTest ? ['vitest'] : [])];
  const allowedAlternation = allow.map((s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
  const lookahead = allow.length > 0 ? `(?!\\.|(?:${allowedAlternation})$)` : '(?!\\.)';
  const allowedText = allowed.length > 0 ? allowed.join(', ') : 'nothing';
  return [
    'error',
    {
      patterns: [
        {
          regex: `^${lookahead}`,
          message: `${packageName} may only import: ${allowedText} (docs/guidelines/general.md → Principles).`,
        },
      ],
    },
  ];
}

function forbidPackages(packageName, forbidden) {
  return [
    'error',
    {
      patterns: [
        {
          group: forbidden.flatMap((name) => [name, `${name}/*`]),
          message: `${packageName} may not depend on this package (sim ← netcode ← client; sim ← server).`,
        },
      ],
    },
  ];
}

const determinism = {
  'no-restricted-globals': ['error', ...bannedGlobals],
  'no-restricted-properties': ['error', ...bannedMath, ...bannedObjectIteration],
  'no-restricted-syntax': ['error', ...determinismSyntax],
};

const PACKAGE_ROOT = /^(.*?\/(?:apps|packages|tools)\/[^/]+)(?:\/|$)/;

/** Folders like tools/aseprite hold shared data, not code: only real packages are protected. */
const isWorkspacePackage = (dir) => existsSync(path.join(dir, 'package.json'));

/**
 * Relative imports must stay inside their own package; other packages are imported by name,
 * so `no-restricted-imports` (and the dependency direction) can see them. Shared data folders
 * without a package.json (tools/aseprite/spec.json) may still be read by relative path.
 */
const noCrossPackageRelative = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow relative imports that leave the current package.' },
    schema: [],
    messages: {
      leaves: '"{{source}}" leaves this package. Import other packages by name (@zodiac/…).',
    },
  },
  create(context) {
    const filename = context.physicalFilename.split(path.sep).join('/');
    const root = PACKAGE_ROOT.exec(filename)?.[1];
    if (!root) return {};
    const check = (node) => {
      const source = node.source?.value;
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const target = path.posix.resolve(path.posix.dirname(filename), source);
      const targetRoot = PACKAGE_ROOT.exec(target)?.[1];
      if (targetRoot && targetRoot !== root && isWorkspacePackage(targetRoot)) {
        context.report({ node: node.source, messageId: 'leaves', data: { source } });
      }
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

/** Two blocks per package: source files, and tests (which may also import vitest). */
function restrictedPackage(packageName, glob, allowed, extraRules) {
  return [
    {
      files: [glob],
      ignores: [TESTS],
      rules: { ...extraRules, 'no-restricted-imports': onlyImports(packageName, allowed, false) },
    },
    {
      files: [glob.replace('**/*.ts', TESTS)],
      rules: { ...extraRules, 'no-restricted-imports': onlyImports(packageName, allowed, true) },
    },
  ];
}

export const boundaryConfigs = [
  {
    plugins: { zodiac: { rules: { 'no-cross-package-relative': noCrossPackageRelative } } },
    rules: { 'zodiac/no-cross-package-relative': 'error' },
  },
  ...restrictedPackage('sim', SIM, [], determinism),
  ...restrictedPackage('netcode', NETCODE, ['@zodiac/sim'], determinism),
  ...restrictedPackage('protocol', PROTOCOL, ['zod'], {}),
  {
    files: [CLIENT],
    rules: { 'no-restricted-imports': forbidPackages('client', ['@zodiac/server']) },
  },
  {
    files: [SERVER],
    rules: {
      'no-restricted-imports': forbidPackages('server', ['@zodiac/client', '@zodiac/netcode']),
    },
  },
];
