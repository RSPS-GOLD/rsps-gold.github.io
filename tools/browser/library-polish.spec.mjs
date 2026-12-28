import { test, expect } from '@playwright/test';
import { pages } from '../../src/data/pages.mjs';

test.use({ reducedMotion: 'reduce', javaScriptEnabled: false });

test('keyboard users can jump to each server and reach its guides and tools without scripts', async ({ page }) => {
  await page.goto('/guides.html');
  const articles = pages.filter(entry => entry.family === 'guide-article');
  const groups = page.locator('.guide-library-directory__group');
  const jumps = page.locator('.guide-jumps a');
  await expect(jumps).toHaveCount(3);
  await expect(groups).toHaveCount(3);
  await expect(page.locator('.guide-directory-link')).toHaveCount(articles.length);

  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    for (const [index, jump] of (await jumps.all()).entries()) {
      const group = groups.nth(index);
      await jump.press('Enter');
      await expect(group.locator('h3')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(group.locator('.guide-card__logo')).toBeFocused();
      await expect(group.locator('.guide-tools a')).toHaveCount(3);
      const clipped = await group.locator('a').evaluateAll(links => links.filter(link => {
        const rect = link.getBoundingClientRect();
        return rect.left < 0 || rect.right > innerWidth || rect.height < 44;
      }).map(link => link.href));
      expect(clipped, 'Link bounds at width ' + width).toEqual([]);
    }
  }
});
