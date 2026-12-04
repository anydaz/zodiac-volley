import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import { boundaryConfigs, NO_DEFAULT_EXPORT } from './eslint-boundaries.js';

/** Shared flat config for the whole monorepo (docs/guidelines/general.md). */
export const eslintConfig = tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dist-e2e/**',
      '**/storybook-static/**',
      '**/coverage/**',
      'prototype/**',
      'art/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...tseslint.configs.stylistic,
  ...svelte.configs['flat/recommended'],
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      // Named exports only, so renames are tracked.
      'no-restricted-syntax': ['error', NO_DEFAULT_EXPORT],
      // `type` for data shapes, `interface` for things meant to be implemented: not lint-enforceable.
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.svelte'] },
    },
  },
  {
    // Tool config files, Storybook stories and module declarations must default-export.
    files: [
      '**/*.config.{js,ts}',
      '**/svelte.config.js',
      '**/.storybook/**/*.ts',
      '**/*.stories.ts',
      '**/*.d.ts',
    ],
    rules: { 'no-restricted-syntax': 'off' },
  },
  ...boundaryConfigs,
  ...svelte.configs['flat/prettier'],
  prettier,
);
