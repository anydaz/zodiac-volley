import { expect, test } from '@playwright/test';

// PLAN Phase 1 "done": CPU-vs-CPU matches end on the same hash in a real browser as in Node
// (packages/sim/fixtures/cpu-matches.json, pinned by the sim's Vitest suite).

test('CPU-vs-CPU matches end on the Node hashes in the browser', async ({ page }) => {
  await page.goto('/iframe.html?id=dev-sim-determinism--cpu-matches&viewMode=story');
  const section = page.locator('section[data-status]');
  await expect(section).not.toHaveAttribute('data-status', 'running', { timeout: 30_000 });

  const rows = page.getByTestId('sim-row');
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) {
    expect(await row.getAttribute('data-actual')).toBe(await row.getAttribute('data-expected'));
  }
  await expect(section).toHaveAttribute('data-status', 'match');
});
