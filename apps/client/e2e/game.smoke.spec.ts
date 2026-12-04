import { expect, test, type Page } from '@playwright/test';

// PLAN P2.8: the real game boots, a player picks an animal, and a match against the CPU runs
// for 5 seconds without a single console error. Runs against the `e2e` build (`window.__zv`).

type Handle = { screen: string; state: { frame: number } | null };

const frameOf = (page: Page): Promise<number | null> =>
  page.evaluate(() => (globalThis as unknown as { __zv: Handle }).__zv.state?.frame ?? null);

test('boots, picks an animal and plays 5 s against the CPU without console errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  const stage = page.locator('[data-screen]');
  await expect(stage).toHaveAttribute('data-screen', 'title');

  // Keyboard only: each menu opens with its default choice focused.
  await expect(page.getByRole('button', { name: 'Play' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage).toHaveAttribute('data-screen', 'modeSelect');
  await expect(page.getByRole('button', { name: /1 Player/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage).toHaveAttribute('data-screen', 'select');

  // Move to the next animal and lock in; the CPU rolls, then the match starts.
  await page.keyboard.press('KeyD');
  await page.keyboard.press('Enter');
  await expect(stage).toHaveAttribute('data-screen', 'match', { timeout: 10_000 });

  const startFrame = (await frameOf(page)) ?? 0;
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyW');
  await page.waitForTimeout(4_400);

  // 5 s at 60 Hz is 300 frames; allow for a slow CI machine.
  const endFrame = (await frameOf(page)) ?? 0;
  expect(endFrame - startFrame).toBeGreaterThan(150);
  await expect(stage).toHaveAttribute('data-screen', 'match');
  expect(errors).toEqual([]);
});

test('pauses with Escape and quits to the title', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('[data-screen]');
  await expect(page.getByRole('button', { name: 'Play' })).toBeFocused();
  await page.keyboard.press('Enter');
  // Wait for each menu: a key pressed before it renders goes to the previous screen.
  await expect(page.getByRole('button', { name: /1 Player/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage).toHaveAttribute('data-screen', 'select');
  await page.keyboard.press('Enter');
  await expect(stage).toHaveAttribute('data-screen', 'match', { timeout: 10_000 });

  await page.keyboard.press('Escape');
  await expect(stage).toHaveAttribute('data-screen', 'paused');
  const pausedFrame = await frameOf(page);
  await page.waitForTimeout(300);
  expect(await frameOf(page)).toBe(pausedFrame);

  await page.keyboard.press('KeyQ');
  await expect(stage).toHaveAttribute('data-screen', 'title');
  expect(await frameOf(page)).toBeNull();
});
