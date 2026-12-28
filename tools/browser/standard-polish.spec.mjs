import { test, expect } from '@playwright/test';
import { pages } from '../../src/data/pages.mjs';
import { formatPublishedRate } from '../../src/data/site.mjs';

const shops = pages.filter(page => page.family === 'commercial-standard');
test.use({ reducedMotion: 'reduce' });

test('standard shops show the published rate or quote status alongside an accessible first field', async ({ page }) => {
  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 720 });
    for (const shop of shops) {
      await page.goto(shop.pathname);
      const price = formatPublishedRate(shop.server) || 'Price on request';
      const crumbs = page.locator('nav.breadcrumbs');
      await expect(crumbs.locator('a')).toHaveAttribute('href', '/');
      await expect(crumbs.locator('[aria-current="page"]')).toBeVisible();
      await expect(page.locator('.shop-rate'), shop.output).toContainText(price);
      await expect(page.locator('.server-quote input').first(), shop.output + ' at ' + width).toBeInViewport({ ratio: 1 });
      const example = page.locator('[data-quote-example]');
      if (shop.server !== 'other') {
        await expect(example).toBeInViewport({ ratio: 1 });
        expect((await example.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
      const scene = await page.evaluate(() => performance.getEntriesByType('resource')
        .some(entry => entry.name.includes('rsps-adventure-background')));
      expect(scene, shop.output).toBe(false);
      await page.locator('#rates a[href="#server-quote-title"]').click();
      await expect(page.locator('#server-quote-title')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#server-quote-title')).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});
