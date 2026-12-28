import { test, expect } from '@playwright/test';
import { pages } from '../../src/data/pages.mjs';

const guides = pages.filter(entry => entry.family.startsWith('guide-'));
test.use({ reducedMotion: 'reduce' });

const tools = [
  ['impact-hunter', '#progression'],
  ['impact-thieving', '#progression'],
  ['impact-slayer', '#slayer-levels'],
  ['impact-donator-benefits', '#comparison'],
  ['roat-pkz-donator-ranks', '#comparison'],
  ['spawnpk-donator-ranks', '#rank-ladder'],
  ['spawnpk-starter', '#pet-notes', 2],
  ['impact-money-making', '#comparison'],
  ['roat-pkz-money-making', '#comparison'],
  ['spawnpk-money-making', '[data-finder-results]', 2],
];

for (const enabled of [true, false]) {
  test.describe('Guide tools with JavaScript ' + (enabled ? 'enabled' : 'disabled'), () => {
    test.use({ javaScriptEnabled: enabled });
    test('interactive controls require a working script and the reference material stays available', async ({ page }) => {
      for (const [guide, reference, count = 1] of tools) {
        await page.goto('/' + guide + '-guide.html');
        await expect(page.locator('[data-guide-tool]'), guide).toHaveCount(count);
        await expect(page.locator('[data-guide-tool]:visible'), guide).toHaveCount(enabled ? count : 0);
        await expect(page.locator(reference), guide).toBeVisible();
      }
    });
  });
}

test('guide links clear the desktop header and contents stay reachable in short windows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  for (const { pathname, family } of guides) {
    await page.goto(pathname);
    const obscured = await page.evaluate(() => {
      const header = document.querySelector('.site-header');
      const links = document.querySelectorAll('main a[href^="#"], .skip-link');
      const hashes = new Set(Array.from(links, link => link.hash));
      return [...hashes].filter(hash => {
        const target = document.getElementById(hash.slice(1));
        if (!target?.getClientRects().length) return true;
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
        return target.getBoundingClientRect().top < header.getBoundingClientRect().bottom - 1;
      });
    });
    expect(obscured, pathname).toEqual([]);
    if (family !== 'guide-article') continue;

    const contents = page.locator('.guide-toc');
    await contents.evaluate(el => el.scrollIntoView({ block: 'start' }));
    const last = contents.locator('a').last();
    await last.focus();
    await expect(last, pathname).toBeInViewport({ ratio: 0.99 });
    await expect(contents, pathname).toBeInViewport({ ratio: 0.99 });
  }
});

test('Roat PKZ money guide keeps the logo inside its column on small laptops', async ({ page }) => {
  await page.goto('/roat-pkz-money-making-guide.html');
  for (const width of [1040, 1120, 1151, 1160, 1200]) {
    await page.setViewportSize({ width, height: 750 });
    const layout = await page.locator('.server-article-hero__logo').evaluate(logo => ({
      right: logo.getBoundingClientRect().right,
      edge: logo.parentElement.getBoundingClientRect().right,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    expect(layout.right).toBeLessThanOrEqual(layout.edge + 1);
    expect(layout.overflow).toBeLessThanOrEqual(1);
  }
});

test.describe('guide navigation without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test('the initial mobile header links to the focusable contents heading', async ({ page }) => {
    for (const { pathname } of guides.filter(entry => entry.family === 'guide-article')) {
      await page.goto(pathname);
      const jump = page.locator('.guide-context__inner .guide-jump');
      await expect(jump, pathname).toBeVisible();
      await jump.press('Enter');
      await expect(page.locator('.guide-toc .kicker'), pathname).toBeFocused();
    }
  });
});

test('phone and tablet contents links fit without sideways scrolling and support keyboard access', async ({ page }) => {
  for (const { pathname } of guides.filter(entry => entry.family === 'guide-article')) {
    await page.goto(pathname);
    for (const width of [320, 768, 920]) {
      await page.setViewportSize({ width, height: 740 });
      const label = pathname + ' at ' + width;
      const trail = page.locator('main .breadcrumbs');
      await expect(trail.locator('.guide-context__hub-link'), label).toBeVisible();
      expect((await trail.boundingBox()).height, label).toBeLessThan(65);
      const jump = trail.locator('.guide-jump');
      await jump.press('Enter');
      await expect(page.locator('.guide-toc .kicker'), label).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('.guide-toc a').first(), label).toBeFocused();
      const clipped = await page.locator('.guide-toc').evaluate(toc => {
        const bounds = toc.getBoundingClientRect();
        return Array.from(toc.querySelectorAll('a')).filter(link => {
          const rect = link.getBoundingClientRect();
          return rect.left < bounds.left || rect.right > bounds.right || rect.height < 24;
        }).map(link => link.hash);
      });
      expect(clipped, label).toEqual([]);
    }
  }
});
