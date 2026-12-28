import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('Impact GP examples, savings and losses produce consistent upgrade estimates', async ({ page }) => {
  await page.goto('/impact-money-making-guide.html');
  const examples = page.locator('[data-impact-session]');
  const next = page.locator('#money-goal-link');
  const goal = page.locator('#money-goal-status');
  const target = page.locator('#money-target-price');
  const bank = page.locator('#money-bank-value');
  await expect(page.locator('#example-sessions')).toContainText('hypothetical');
  await expect(examples).toHaveCount(3);
  for (const [index, hourly] of ['140M', '160M', '120M'].entries()) {
    await examples.nth(index).click();
    await expect(page.locator('#profit-calculator-title')).toBeFocused();
    await expect(page.locator('#money-session-source')).toContainText('Example');
    await expect(page.locator('#money-gp-hour')).toHaveText(hourly + ' GP');
  }
  await target.fill('7b');
  await expect(next).toBeHidden();
  await bank.fill('1b');
  await expect(goal).toContainText('50 hours');
  await expect(next).toHaveAttribute('href', 'impact-gold.html?amount=6#server-quote-title');
  for (const raw of ['1.0005b', '6b', '1.9995b']) {
    await bank.fill(raw);
    await expect(next).toHaveAttribute('href', 'impact-gold.html#rates');
  }
  await bank.fill('1b');
  await page.fill('#money-loss-costs', '95m');
  await expect(page.locator('#money-session-source')).not.toContainText('Example');
  await expect(goal).toContainText('profitable session');
  await page.fill('#money-loss-costs', '125m');
  await expect(goal).toContainText('profitable session');
  await bank.fill('7b');
  await expect(next).toBeHidden();
  await bank.fill('8b');
  await expect(goal).toContainText('1,000,000,000 GP left');
  await expect(next).toHaveAttribute('href', 'impact-gold.html#sell');
  await target.fill('-1');
  await expect(next).toBeHidden();
  await expect(target).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#impact-profit-calculator [type="reset"]').click();
  await expect(page.locator('#money-goal')).toBeHidden();
});

test('Donator quotes need a price and cover only the GP still missing', async ({ page }) => {
  await page.goto('/impact-donator-benefits-guide.html');
  const panel = page.locator('#rank-calculator-commerce');
  const bank = page.locator('#rank-bank-gp');
  await page.fill('#current-spent-impax', '0');
  await expect(panel).toBeHidden();
  await page.fill('#price-per-impax', '12m');
  await bank.fill('1b');
  await expect(page.locator('#calculator-cost')).toHaveText('6B GP');
  await expect(panel.locator('[data-action="impact-guide-to-gold"]'))
    .toHaveAttribute('href', 'impact-gold.html?amount=5&ref=impact-donator#server-quote-title');
  for (const value of ['6b', '8b', '-1', 'bad']) {
    await bank.fill(value);
    await expect(panel).toBeHidden();
  }
  await bank.clear();
  await expect(panel).toBeVisible();
  await page.locator('#price-per-impax').clear();
  await expect(panel).toBeHidden();
});

test('Slayer level follows documented tier boundaries and combines with monster search', async ({ page }) => {
  await page.goto('/impact-slayer-guide.html');
  const rows = page.locator('#slayer-directory-body tr:visible');
  const level = page.locator('#slayer-directory-level');
  await level.fill('65');
  await expect(rows).toHaveCount(2);
  await page.fill('#slayer-monster-search', 'Bloodveld');
  await expect(rows).toHaveCount(1);
  await level.fill('85');
  await expect(rows).toHaveCount(0);
  await page.locator('#slayer-monster-search').clear();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Vorkath');
  await level.fill('100');
  await expect(level).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#slayer-directory-filters [type=reset]').click();
  await expect(rows).toHaveCount(18);
});

test('Impact raid and skill links reach the selected section on small screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const [guide, links, count] of [
    ['theatre-of-blood', '.tob-loadouts a', 4],
    ['tombs-of-amascut', '.toa-levels a', 4],
    ['chambers-of-xeric', 'a[href="#void-setup"]', 1],
    ['hunter', '#progression .stage-jump', 11],
    ['thieving', '#comparison tbody a', 9],
  ]) {
    await page.goto('/impact-' + guide + '-guide.html');
    const shortcuts = page.locator(links);
    await expect(shortcuts).toHaveCount(count);
    const link = shortcuts.last();
    const hash = await link.getAttribute('href');
    await link.click();
    await expect(page.locator(hash)).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), guide).toBeLessThanOrEqual(320);
  }
});
