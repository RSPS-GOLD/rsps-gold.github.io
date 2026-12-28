import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('SpawnPK goals lead to each guide, and Mythic vs Cosmic precedes the rank ladder', async ({ page }) => {
  await page.goto('/spawnpk-guide.html');
  await expect(page.locator('.server-guide-card__title')).toHaveText([
    'Start from scratch', 'Earn your first T', 'Compare Donator ranks',
  ]);
  await page.locator('.server-guide-card').filter({ hasText: 'Compare Donator ranks' }).click();
  await expect(page.locator('#rank-calculator ~ #mythic-vs-cosmic ~ #rank-ladder')).toBeVisible();
  await page.fill('#current-total-donated', '7500');
  await page.selectOption('[data-rank-target]', 'cosmic');
  await expect(page.locator('[data-rank-remaining]')).toHaveText('$2,500 remaining');
  await page.selectOption('[data-rank-target]', 'mythic');
  await expect(page.locator('[data-rank-remaining]')).toHaveText('Mythic Donator reached');
});

test('SpawnPK examples distinguish sample math from results, including losses and small hourly rates', async ({ page }) => {
  await page.goto('/spawnpk-money-making-guide.html');
  await expect(page.locator('#quick-answer')).toContainText('zero sessions');
  await page.locator('#quick-answer a[href="#profit-calculator"]').click();
  const hourly = page.locator('[data-calc-output="per-hour-t"]');
  const bags = page.locator('[data-calc-output="per-hour-bags"]');
  const sell = page.locator('[data-calc-surplus] a');
  const buy = page.locator('[data-calc-shortfall] a');
  await expect(sell).toBeHidden();
  await page.fill('#money-gross', '6B');
  await page.fill('#money-supplies', '1B');
  await expect(hourly).toHaveText('—');
  await page.fill('#money-hours', '0.5');
  await expect(hourly).toHaveText('0.01T');
  await expect(bags).toHaveText('100');
  await expect(sell).toBeVisible();
  await expect(sell).toHaveAttribute('href', /spawnpk-gold\.html#spk-sell$/);
  await page.fill('#money-gross', '0.06T');
  await page.fill('#money-supplies', '15B');
  await page.fill('#money-deaths', '5B');
  await page.fill('#money-hours', '2');
  await expect(hourly).toHaveText('0.02T');
  await expect(bags).toHaveText('200');
  await page.fill('#money-gross', '19.9B');
  await expect(hourly).toHaveText('-0.00005T');
  await expect(bags).toHaveText('-0.5');
  await expect(sell).toBeHidden();
  await expect(buy).toBeVisible();
  await page.fill('#money-gross', '1.001T');
  await page.fill('#money-supplies', '996B');
  await expect(hourly).toHaveText('0T');
  await expect(buy).toBeHidden();
  await expect(sell).toBeHidden();
  await page.fill('#money-hours', '0');
  await expect(page.locator('#money-hours')).toHaveAttribute('aria-invalid', 'true');
  await expect(bags).toHaveText('—');
  await expect(buy).toBeHidden();
  await page.getByRole('button', { name: 'Reset calculator' }).click();
  await expect(page.locator('#money-hours')).toHaveAttribute('aria-invalid', 'false');
  await expect(hourly).toHaveText('—');
});

test('SpawnPK pet quotes use the selected pet, cash gap and full ingredient value', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    window.petEvents = [];
    window.addEventListener('rspshub:interaction', e => window.petEvents.push(e.detail));
  });
  await page.goto('/spawnpk-starter-guide.html#spawnpk-pets');
  const result = page.locator('#pet-result');
  const quote = page.locator('#pet-quote');
  const price = page.locator('#pet-price');
  const rates = page.locator('#pet-rates');
  await expect(page.locator('[data-pet="yoshi"]')).toBeVisible();
  await expect(page.locator('#pet-fuse')).toBeHidden();
  await expect(quote).toBeHidden();
  await price.fill('8');
  await page.fill('#pet-bank', '0.5');
  await expect(rates).toHaveAttribute('href', /ref=spawnpk-pets&amount=7\.5#spawnpk-amount$/);
  await page.getByRole('button', { name: 'Copy request' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('7.5T in SpawnPK gold to buy Yoshi');
  await page.locator('#pet-quote a').evaluateAll(links => {
    for (const link of links) link.addEventListener('click', event => event.preventDefault());
  });
  await rates.click();
  await page.locator('[data-action="spawnpk-pet-discord"]').click();
  const actions = await page.evaluate(() => window.petEvents.map(e => e.action));
  expect(actions).toEqual(expect.arrayContaining(['spawnpk-pet-prices', 'spawnpk-pet-discord']));
  await page.evaluate(() => navigator.clipboard.writeText('5\n5'));
  await price.selectText();
  await price.press('Control+v');
  await expect(price).toHaveValue('5 5');
  await expect(quote).toBeHidden();
  for (const bad of ['1,234', '-3', '2e2', '0', '1.22222']) {
    await price.fill(bad);
    await expect(price).toHaveAttribute('aria-invalid', 'true');
    await expect(quote).toBeHidden();
  }
  await page.selectOption('#pet-choice', 'krampus');
  await expect(price).toHaveValue('');
  await expect(page.locator('[data-pet="krampus"]')).toContainText('25 Cursed totems');
  await price.fill('10');
  await page.check('#pet-fuse');
  await page.fill('#pet-missing', '6');
  await expect(quote).toBeHidden();
  await page.fill('#pet-owned', '3');
  await expect(result).toContainText('Fusion costs 9T');
  await expect(result).toContainText('Fusion saves 1T');
  await expect(page.locator('#pet-message')).toContainText('5.5T in SpawnPK gold to fuse Cursed krampus');
  await page.fill('#pet-owned', '4');
  await expect(result).toContainText('equal in value');
  await expect(result).toContainText('Fusion leaves a gap of 5.5T');
  await page.fill('#pet-owned', '5');
  await expect(result).toContainText('Buying saves 1T');
  await expect(page.locator('#pet-message')).toContainText('9.5T in SpawnPK gold to buy Cursed krampus');
  await page.selectOption('#pet-choice', 'fairy');
  await expect(page.locator('[data-pet="fairy"]')).toContainText('250 Treasure fairy pets');
  await expect(quote).toBeHidden();
  await price.fill('1.5');
  await expect(result).toContainText('below the');
  await expect(rates).not.toHaveAttribute('href', /[?&]amount=/);
  await expect(page.locator('#pet-message')).not.toContainText('1T in SpawnPK gold');
  await price.fill('2148');
  await expect(result).toContainText('2147T');
  await expect(rates).not.toHaveAttribute('href', /[?&]amount=/);
  await price.fill('5.5001');
  await expect(result).toContainText('3 decimal places');
  await expect(rates).not.toHaveAttribute('href', /[?&]amount=/);
  await page.fill('#pet-bank', '6');
  await expect(quote).toBeHidden();
  await expect(result).toContainText('enough gold');
  await expect.poll(() => page.evaluate(() => window.petEvents.map(e => e.action))).toContain('spawnpk-pet-view');
  const events = await page.evaluate(() => window.petEvents.filter(e => e.action === 'spawnpk-pet-calculated'));
  expect(events.map(e => e.label)).toEqual(['yoshi', 'krampus', 'fairy']);
  await page.getByRole('button', { name: 'Reset pet calculator' }).click();
  await expect(page.locator('#pet-choice')).toHaveValue('yoshi');
  await expect(result).toContainText('Enter the finished price');
});

test.describe('SpawnPK without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('Pet notes and recipes remain available', async ({ page }) => {
    await page.goto('/spawnpk-starter-guide.html#spawnpk-pets');
    await expect(page.locator('#pet-choice')).toBeHidden();
    await expect(page.locator('#pet-notes [data-pet]:visible')).toHaveCount(3);
    await expect(page.locator('#pet-price')).toBeHidden();
  });
});
