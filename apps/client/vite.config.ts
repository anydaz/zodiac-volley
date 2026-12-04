import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

import { asepriteExport } from './vite/aseprite-export.ts';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const spritesDir = fileURLToPath(new URL('./src/assets/sprites', import.meta.url));
const courtDir = fileURLToPath(new URL('./src/assets/court', import.meta.url));
const hudDir = fileURLToPath(new URL('./src/assets/hud', import.meta.url));
const uiDir = fileURLToPath(new URL('./src/assets/ui', import.meta.url));

export default defineConfig({
  plugins: [svelte(), asepriteExport({ repoRoot, spritesDir, courtDir, hudDir, uiDir })],
  test: {
    include: ['src/**/*.test.ts', 'vite/**/*.test.ts'],
  },
});
