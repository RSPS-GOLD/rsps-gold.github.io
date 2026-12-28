import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });

test('Roat PKZ kit, rank and PKP cards link directly to their tools', async ({ page }) => {
  await page.goto('/roat-pkz-guide.html');
  const links = await page.locator('#guide-library .server-guide-card').evaluateAll(cards => cards.map(card => card.hash));
  expect(links).toEqual(['#custom-kits', '#rank-finder', '#calculator']);
  await page.locator('#guide-library .server-guide-card').first().click();
  await expect(page.locator('#pure-kit')).toContainText('1,200 PKP');
  await page.locator('#pure-kit a[href$="#calculator"]').click();
  await expect(page).toHaveURL(/roat-pkz-money-making-guide\.html#calculator$/);
});

test('Roat rank ticket prices follow the selected perks and quote only an exact gap', async ({ page }) => {
  await page.goto('/roat-pkz-donator-ranks-guide.html#rank-finder');
  const price = page.locator('#roat-ticket-price');
  const bank = page.locator('#roat-ticket-bank');
  const total = page.locator('[data-ticket-total]');
  const link = page.locator('[data-ticket-quote]');
  await expect(price).toBeHidden();
  await page.check('#rank-finder [value="banking"]');
  await expect(page.locator('[data-ticket-name]')).toHaveText('Super Donator');
  await price.fill('1,500M');
  await expect(price).toHaveAttribute('aria-invalid', 'true');
  await expect(link).toBeHidden();
  await price.fill('9,500,000');
  await bank.fill('2M');
  await expect(total).toContainText('7,500,000 PKP still needed');
  await expect(link).toHaveAttribute('href', /roat-pkz-gold\.html\?amount=7\.5#server-quote-title$/);
  await page.check('#rank-finder [value="royal-zones"]');
  await expect(page.locator('[data-ticket-name]')).toHaveText('Royal Donator');
  await expect(price).toHaveValue('');
  await expect(link).toBeHidden();
  await price.fill('15,5M');
  await expect(total).toContainText('13,500,000 PKP still needed');
  await page.uncheck('#rank-finder [value="royal-zones"]');
  await expect(price).toHaveValue('9,500,000');
  for (const value of ['4.501M', '1', '7M']) {
    await bank.fill(value);
    await expect(link).toHaveAttribute('href', /roat-pkz-gold\.html#server-quote-title$/);
  }
  await bank.fill('9.5M');
  await expect(total).toContainText('Fully funded');
  await expect(link).toBeHidden();
  await bank.fill('-1');
  await expect(bank).toHaveAttribute('aria-invalid', 'true');
  await expect(link).toBeHidden();
  await bank.clear();
  await page.selectOption('#roat-owned-rank', 'super-donator');
  await expect(price).toBeDisabled();
  await expect(total).toContainText('No ticket needed');
  await expect(link).toBeHidden();
  await page.click('[data-roat-rank-reset]');
  await page.check('#rank-finder [value="banking"]');
  await expect(price).toHaveValue('');
  await expect(price).toBeEnabled();
});

test('Roat PKP hourly models reconcile with filters, scroll prices and death losses', async ({ page }) => {
  await page.goto('/roat-pkz-money-making-guide.html');
  for (const [id, value] of Object.entries({ stage: 'endgame', risk: 'high', attention: 'high', access: 'royal' })) {
    await page.selectOption('#money-' + id, value);
  }
  const rates = await page.locator('[data-roat-estimate]').allTextContents();
  expect(rates).toHaveLength(10);
  const results = page.locator('[data-roat-money-results] .roat-model-net');
  expect((await results.allTextContents()).sort()).toEqual([...rates].sort());
  const equations = await page.locator('.roat-model-sum').allTextContents();
  expect(equations).toHaveLength(10);
  equations.forEach((equation, index) => {
    const [gross, scrolls, other, net] = equation.replaceAll(',', '').replaceAll('−', '-').match(/-?\d+/g).map(Number);
    expect(gross - scrolls - other).toBe(net);
    expect(equation).toContain(rates[index]);
  });
  expect(rates).toContain('−169,936 PKP/h');
  expect(rates).toContain('−258,812 PKP/h');
  await page.selectOption('#money-access', 'none');
  await expect(results).toHaveCount(7);
  await page.fill('#roat-session-minutes', '60');
  await page.fill('#roat-gross', '811188');
  await page.fill('#roat-scrolls', '1070000');
  const hourly = page.locator('[data-roat-calc-output="hourly"]');
  await expect(hourly).toHaveText('-258,812 PKP');
  await page.fill('#roat-deaths', '2');
  await page.fill('#roat-loss-per-death', '1K');
  await expect(hourly).toHaveText('-260,812 PKP');
});
