import { defineConfig, devices } from '@playwright/test';

/** Storybook build: Sprite Lab screenshots and the browser determinism check. */
const STORYBOOK_PORT = 6007;
/** The game itself, built in `e2e` mode (production build plus the debug handle). */
const GAME_PORT = 6008;

export default defineConfig({
  testDir: 'e2e',
  // Baselines per OS: GPUs and font rendering differ between macOS and Linux CI.
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  expect: {
    // Pixel art: any changed pixel is a real change.
    toHaveScreenshot: { maxDiffPixels: 0, animations: 'disabled' },
  },
  use: {
    ...devices['Desktop Chrome'],
    deviceScaleFactor: 1,
  },
  projects: [
    {
      name: 'storybook',
      testMatch: ['sprite-lab.visual.spec.ts', 'sim-determinism.spec.ts'],
      use: { baseURL: `http://127.0.0.1:${STORYBOOK_PORT}` },
    },
    {
      name: 'game',
      testMatch: ['*.smoke.spec.ts'],
      use: { baseURL: `http://127.0.0.1:${GAME_PORT}` },
    },
  ],
  webServer: [
    {
      command: `pnpm build-storybook --quiet && pnpm exec vite preview --outDir storybook-static --host 127.0.0.1 --port ${STORYBOOK_PORT} --strictPort`,
      url: `http://127.0.0.1:${STORYBOOK_PORT}/iframe.html`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `pnpm exec vite build --mode e2e --outDir dist-e2e --logLevel warn && pnpm exec vite preview --mode e2e --outDir dist-e2e --host 127.0.0.1 --port ${GAME_PORT} --strictPort`,
      url: `http://127.0.0.1:${GAME_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
