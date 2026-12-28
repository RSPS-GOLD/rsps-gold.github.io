import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('backward tabbing in a standard storefront keeps FAQ questions clear of the header', async ({ page }) => {
  for (const width of [1024, 1440, 390]) {
    await page.setViewportSize({ width, height: 675 });
    await page.goto('/alora-gold.html');
    const questions = page.locator('#faq summary');
    await questions.last().evaluate(async el => {
      await document.fonts.ready;
      el.focus();
      // Start just below the header, with the previous question above it.
      scrollBy(0, el.getBoundingClientRect().top - 90);
    });
    await page.keyboard.press('Shift+Tab');
    const previous = questions.nth(-2);
    await expect(previous).toBeFocused();
    await expect(previous).toBeInViewport({ ratio: 1 });
    const header = await page.locator('.site-header').boundingBox();
    expect((await previous.boundingBox()).y).toBeGreaterThanOrEqual(header.y + header.height);
  }
});

test('clearing the sale keeps the previous purchase out of contact and language changes', async ({ page }) => {
  for (const slug of ['impact', 'roat-pkz']) {
    const path = '/' + slug + '-gold.html';
    await page.goto(path + '?amount=12#server-quote-title');
    const contact = page.locator('[data-contact-quote]');
    await contact.locator('summary').click();
    await page.locator('.gold-intro a[href="#sell"]').click();
    for (const language of ['es', 'en']) {
      const sale = page.locator('#sell-amount');
      await sale.fill('8');
      await sale.clear();
      await expect(page.locator('#sell-message')).toBeEmpty();
      await expect(page.locator('.seller-quote .copy-btn')).toBeDisabled();
      await expect(page.locator('[data-contact-sale]')).toBeVisible();
      await expect(contact).toBeHidden();
      await expect(contact.locator('[data-final-message]')).toBeEmpty();
      await page.click('.language-trigger');
      await page.click('.language-option[data-language-code="' + language + '"]');
      await expect(page).toHaveURL((language === 'es' ? '/es' : '') + path + '?amount=12#sell');
      await expect(page.locator('[data-contact-sale]')).toBeVisible();
    }
    await page.fill('[data-quote-amount]', '15');
    await expect(contact).toBeVisible();
    await expect(contact.locator('details')).not.toHaveAttribute('open', '');
    await expect(contact.locator('[data-final-message]')).toContainText('15');
  }
});

test('linked estimates track edits, history and copied requests without exposing ordinary visits', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.copied = text; },
    } });
  });
  const amount = page.locator('[data-quote-amount]');
  const copy = page.locator('[data-copy-target="server-quote-message"]');
  const message = page.locator('[data-quote-message]');
  for (const slug of ['alora', 'orion', 'ferox']) {
    const path = '/' + slug + '-gold.html';
    await page.goto(path + '?ref=guide&amount=10#contact');
    await page.locator('#contact a[href="#server-quote-title"]').click();
    await amount.fill('30,5B');
    await expect(page).toHaveURL(path + '?ref=guide&amount=30.5#server-quote-title');
    await page.locator('.request-preview summary').click();
    await expect(message).toContainText('Amount: 30.5B');
    await copy.click();
    await expect.poll(() => page.evaluate(() => window.copied)).toBe(await message.textContent());
    await page.goBack();
    await expect(amount).toHaveValue('10');
    await expect(message).toContainText('Amount: 10B');
    await page.goForward();
    await expect(amount).toHaveValue('30.5');
    await page.reload();
    await expect(amount).toHaveValue('30.5');
    await amount.fill('30M');
    await expect(copy).toBeDisabled();
    await expect(message).toBeEmpty();
    await expect(page).toHaveURL(path + '?ref=guide#server-quote-title');
    await page.goto(path + '?ref=guide');
    await amount.fill('15');
    await expect(page).toHaveURL(path + '?ref=guide');
  }
});

test('abbreviated guide amounts match their whole GP and PKP equivalents', async ({ page }) => {
  for (const slug of ['impact', 'roat-pkz']) {
    const impact = slug === 'impact';
    const unit = impact ? ' GP' : ' PKP';
    await page.goto('/' + slug + '-money-making-guide.html');
    await page.fill(impact ? '#money-session-minutes' : '#roat-session-minutes', '30');
    await page.fill(impact ? '#money-loot-value' : '#roat-gross', '1.001M');
    if (impact) await page.fill('#money-loss-costs', '0');
    const supplies = page.locator(impact ? '#money-supply-costs' : '#roat-supplies');
    const net = page.locator(impact ? '#money-net-profit' : '[data-roat-calc-output="net"]');
    const hourly = page.locator(impact ? '#money-gp-hour' : '[data-roat-calc-output="hourly"]');
    for (const delta of [0, 1, -1]) {
      await supplies.fill(String(1001000 - delta));
      await expect(net).toHaveText(delta + unit);
      await expect(hourly).toHaveText(2 * delta + unit);
      await expect(page.locator('.money-calculator__result')).toHaveClass(
        delta === 0 ? /is-neutral/ : delta > 0 ? /is-positive/ : /is-negative/);
    }
  }
});

test('editing the Slayer level replaces the previous tier, including invalid and empty input', async ({ page }) => {
  await page.goto('/impact-slayer-guide.html');
  const level = page.locator('#slayer-current-level');
  const tier = page.locator('#slayer-tier-result');
  await level.fill('64');
  await level.press('Enter');
  await expect(tier).toContainText('Normal tasks award 400');
  await level.fill('85');
  await level.press('Tab');
  await expect(tier).toContainText('Elite tasks award 1,250');
  await level.fill('100');
  await expect(level).toHaveAttribute('aria-invalid', 'true');
  await expect(tier).not.toContainText('Elite');
  await level.clear();
  await expect(level).toHaveAttribute('aria-invalid', 'false');
  await expect(tier).toContainText('Enter your current level');
});
