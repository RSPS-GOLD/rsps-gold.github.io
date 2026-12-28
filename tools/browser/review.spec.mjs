import { test, expect } from '@playwright/test';
import { DISCORD } from '../../src/data/site.mjs';

test.use({ reducedMotion: 'reduce' });
const validCopy = '[data-copy-target="server-quote-message"]';

test('custom quotes wait for the currency and explain equivalent units without changing the order', async ({page}) => {
  await page.goto('/other-rsps-gold.html');
  const error = page.locator('[data-quote-error]');
  const amount = page.locator('[data-quote-amount]');
  await page.fill('[data-quote-server]', 'Example');
  await expect(error).toBeEmpty();
  await amount.fill('2500M');
  await expect(error).toContainText('currency');
  await page.fill('[data-quote-currency]', 'Tokens');
  await expect(error).toContainText('2.5B');
  await expect(page.locator(validCopy)).toBeDisabled();
  for (const value of ['1,500M','1.500M']) {
    await amount.fill(value);
    await expect(page.locator('#order-notation')).toContainText('1.5M = 1,500,000');
    await expect(page.locator('[data-quote-message]')).toContainText('Amount: 1.5M');
  }
  await amount.fill('1500M');
  await expect(page.locator('#order-notation')).toBeHidden();
  await expect(page.locator('[data-quote-message]')).toContainText('Amount: 1500M');
  await expect(page.locator(validCopy)).toBeEnabled();
});

test('decimal hints use exact localized counts on all six main calculators', async ({page}) => {
  for (const lang of ['', 'es/']) {
    for (const [server, unit, power] of [['impact','B',9],['roat-pkz','M',6],['spawnpk','T',12]]) {
      await page.goto('/' + lang + server + '-gold.html');
      const input = page.locator('[data-quote-amount], #spawnpk-amount');
      await input.fill('5,125' + unit);
      const note = page.locator('#order-notation');
      await expect(note).toHaveCount(1);
      await expect(note).toContainText((5.125 * 10 ** power).toLocaleString(lang ? 'es-ES' : 'en-US'));
      await expect(input).toHaveAttribute('data-validated-amount', '5.125');
      await expect(page.locator('.gold-presets img').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await input.fill('5.1250');
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(note).toBeHidden();
      await input.fill('5.12');
      await expect(note).toBeHidden();
    }
  }
});

test('bad deep links never silently show a default quote and the next valid choice clears the error', async ({page}) => {
  await page.goto('/impact-gold.html?amount=12.3456&ref=impact-donator');
  await expect(page.locator('[data-quote-error]')).toContainText('Invalid amount');
  await expect(page.locator('[data-stack-result]')).toBeHidden();
  await expect(page.locator(validCopy)).toBeDisabled();
  await page.click('[data-impact-preset="50"]');
  await expect(page.locator('[data-quote-error]')).toBeEmpty();
  await expect(page.locator('[data-stack-price]')).toContainText('$60.00');
  await expect(page.locator(validCopy)).toBeEnabled();
});

test('when clipboard access fails the nearest request is revealed and selected for manual copying', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText: async text => {
      if (!window.allowWrite) throw new Error('Clipboard blocked');
      window.copied = text;
    }}});
    document.execCommand = () => false;
  });
  for (const slug of ['impact','alora','spawnpk','es/spawnpk']) {
    await page.goto('/' + slug + '-gold.html');
    await page.fill('[data-quote-amount], #spawnpk-amount','10');
    const buttons = page.locator(validCopy + ', [data-action="copy-spawnpk-order"]');
    for (const button of await buttons.all()) {
      await button.click();
      const message = await button.evaluate(el => {
        const target = el.closest('#contact')?.querySelector('[data-final-message]') || document.getElementById(el.dataset.copyTarget);
        return target.textContent.trim();
      });
      expect(message).toContain('10');
      await expect.poll(() => page.evaluate(() => getSelection().toString().trim())).toBe(message);
    }
    await page.evaluate(() => { window.allowWrite = true; });
    await buttons.first().click();
    await expect(page.locator('#copy-toast')).toContainText(DISCORD.username);
    expect(await page.evaluate(() => window.copied)).toContain('10');
  }
});

test('selling from every smaller store leads to the three relevant sections', async ({page}) => {
  for (const server of ['alora','runex','ferox','orion','near-reality','other-rsps']) {
    await page.goto('/' + server + '-gold.html');
    expect(await page.locator('.selling-links a').evaluateAll(links => links.map(a => a.pathname + a.hash)))
      .toEqual(['/impact-gold.html#sell','/roat-pkz-gold.html#sell','/spawnpk-gold.html#spk-sell']);
  }
});

test('missing pages keep a real 404 response and resolve recovery links from any path', async ({page}) => {
  const response = await page.goto('/old/missing/guide.html');
  expect(response.status()).toBe(404);
  expect(response.headers()['content-type']).toContain('text/html');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await page.click('main a[href="/guides.html"]');
  await page.click('a[href="#all-guide-articles"]');
  await expect(page.locator('#all-guide-articles-title')).toBeInViewport();
  const asset = await page.request.get('/assets/missing.webp');
  expect(asset.status()).toBe(404);
  expect(await asset.text()).not.toContain('<html');
});

test('Slayer search explains zero results and recovers when a real monster is entered', async ({page}) => {
  await page.goto('/impact-slayer-guide.html');
  const empty = page.locator('#slayer-directory-empty');
  await page.fill('#slayer-monster-search','zzz-no-match-zzz');
  await expect(empty).toBeVisible();
  await page.fill('#slayer-monster-search','Bloodveld');
  await expect(empty).toBeHidden();
});
