import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

// PLAN A7: one screenshot per character × animation × frame, from the Sprite Lab.
// Frames come from the exported sheets, so new characters and frames are covered
// automatically. Update baselines after intended art changes: pnpm test:visual:update

const spritesDir = fileURLToPath(new URL('../src/assets/sprites/', import.meta.url));

type Tag = { name: string; from: number; to: number };

const sheets = readdirSync(spritesDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((file) => {
    const data = JSON.parse(readFileSync(spritesDir + file, 'utf8')) as {
      meta: { frameTags: Tag[] };
    };
    return { id: file.slice(0, -'.json'.length), tags: data.meta.frameTags };
  });

for (const { id, tags } of sheets) {
  test.describe(id, () => {
    for (const tag of tags) {
      const frameCount = tag.to - tag.from + 1;
      for (let frame = 0; frame < frameCount; frame++) {
        test(`${tag.name} frame ${frame + 1}`, async ({ page }) => {
          const args = [
            `character:${id}`,
            `animation:${tag.name}`,
            'playing:!false',
            `frame:${frame}`,
            'zoom:2',
            'facing:1',
            'background:light',
            'showHitbox:!true',
          ].join(';');
          await page.goto(`/iframe.html?id=sprites-sprite-lab--ox&viewMode=story&args=${args}`);
          await expect(page.getByText(`frame ${frame + 1} / ${frameCount}`)).toBeVisible();
          await expect(page.locator('canvas')).toHaveScreenshot(
            `${id}/${tag.name}-${frame + 1}.png`,
          );
        });
      }
    }
  });
}
