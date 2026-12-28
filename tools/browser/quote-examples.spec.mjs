import { test, expect } from '@playwright/test';
import { SERVERS } from '../../src/data/site.mjs';

test.use({ reducedMotion: 'reduce', viewport: { width: 320, height: 720 } });

const examples = [
  ['alora', 'alora', '1.5', '1.5B'],
  ['orion', 'orion', '2.2', '2.2B'],
  ['ferox', 'ferox', '0.75', '0.75B'],
  ['nearReality', 'near-reality', '250M', '250M'],
  ['runex', 'runex', '500M', '500M'],
];

test('examples fill a reviewable quote and never overwrite an amount or auto-copy it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const [id, slug, raw, amount] of examples) {
    const server = SERVERS[id];
    await page.goto('/' + slug + '-gold.html');
    const field = page.locator('[data-quote-amount]');
    const button = page.locator('[data-quote-example]');
    await page.evaluate(() => navigator.clipboard.writeText('unchanged'));
    await expect(field).toHaveValue('');
    await expect(button).toBeVisible();
    await button.press('Enter');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(raw);
    await expect(button).toBeHidden();
    const preview = page.locator('[data-quote-message]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('Amount: ' + amount);
    await expect(preview).toContainText('Currency: ' + server.currency.canonicalName);
    const price = server.publishedRate;
    await expect(page.locator('[data-quote-estimate]')).toContainText(price
      ? 'From $' + (Number(raw) * price.usd).toFixed(2) + ' USD before fees'
      : 'Price on request');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('unchanged');
    await field.fill(price ? '4' : '700M');
    await expect(preview).toContainText('Amount: ' + (price ? '4B' : '700M'));
    await field.clear();
    await expect(button).toBeVisible();
    await expect(preview).toBeHidden();
    expect(new URL(page.url()).search).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('costs come from the current rate and quotation details work without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    for (const [id, slug, value] of examples) {
      await page.goto('/' + slug + '-gold.html');
      await expect(page.locator('[data-quote-example]')).toBeHidden();
      await expect(page.locator('[data-quote-contact]')).toBeVisible();
      const rate = SERVERS[id].publishedRate;
      const panel = page.locator('.quote-example');
      if (rate) {
        const total = Number(value) * rate.usd;
        await expect(panel).toContainText('from $' + total.toFixed(Number.isInteger(total) ? 0 : 2) + ' before fees');
      } else {
        await expect(panel).toContainText(value);
        await expect(panel).not.toContainText('$');
      }
    }
  } finally { await page.close(); }
});

test('a pet budget carries across languages without disclosing arbitrary referral text', async ({ page }) => {
  await page.goto('/spawnpk-starter-guide.html#spawnpk-pets');
  await page.fill('#pet-price', '10');
  await page.fill('#pet-bank', '2.5');
  await page.click('#pet-rates');
  const message = page.locator('#spawnpk-order-message');
  await expect(message).toContainText('7.5T');
  await expect(message).toContainText('saving for a SpawnPK pet');
  await page.locator('.language-trigger').click();
  await page.locator('.language-option[data-language-code="es"]').click();
  await expect(page.locator('#spawnpk-amount')).toHaveValue(/7[.,]5/);
  await expect(message).toContainText('ahorrando para una mascota');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://rsps-gold.com/es/spawnpk-gold.html');
  await page.goto('/spawnpk-gold.html?ref=untrusted&amount=5');
  await expect(message).not.toContainText(/untrusted|SpawnPK pet/);
});
