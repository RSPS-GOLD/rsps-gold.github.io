import { test, expect } from '@playwright/test';
import { checkHeroLayout } from './hero-layout.mjs';
import { DISCORD } from '../../src/data/site.mjs';

test.describe('Impact on high-density phones', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true });

  test('header and footer share one small logo download', async ({ page }) => {
    const downloaded = [];
    page.on('request', request => {
      if (request.url().includes('/brand/rsps-gold-hub-logo-')) downloaded.push(request.url());
    });
    await page.goto('/impact-gold.html');
    const logos = page.locator('.logo--image img, .logo--footer-image img');
    await expect(logos).toHaveCount(2);
    await logos.last().scrollIntoViewIfNeeded();
    const sources = await logos.evaluateAll(images => Promise.all(images.map(async image => {
      await image.decode();
      return image.currentSrc;
    })));
    expect(sources[0]).toMatch(/logo-320\.webp$/);
    expect(sources[1]).toBe(sources[0]);
    expect(downloaded).toEqual([sources[0]]);
  });
});

// Expected full-order totals are independent of the site's pricing code.
const presets = [
  { value: 5, rate: 2, usd: 10 },
  { value: 15, rate: 1.35, usd: 20.25 },
  { value: 50, rate: 1.20, usd: 60 },
  { value: 100, rate: 1, usd: 100 },
];
const colors = {
  thousands: 'rgb(255, 255, 255)',
  millions: 'rgb(0, 255, 128)',
};

for (const [lang, path] of [['en-US', '/impact-gold.html'], ['es-ES', '/es/impact-gold.html']]) {
  const tokens = count => count.toLocaleString(lang, { useGrouping: 'always' });
  const money = usd => '$' + usd.toLocaleString(lang, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
  });
  const rateText = rate => money(rate) + (lang === 'es-ES' ? ' por 1B' : ' per 1B');

  test(`Impact FAQ, order totals and Discord identity stay consistent (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.lastCopy = text; } } });
    });
    await page.goto(path + '#faq');
    const faq = page.locator('#faq');
    const contact = page.locator('#contact');
    const request = contact.locator('[data-contact-quote]');
    const input = page.locator('[data-quote-amount]');
    await expect(request).toBeHidden();
    await expect(contact.locator('[data-contact-intro]')).toBeVisible();
    await expect(contact.locator('.impact-dm-help')).toHaveCount(1);
    await expect(contact.locator('.gold-pair > #safety')).toBeVisible();
    await page.locator('#sell a[href="#safety"]').click();
    await expect(contact.locator('[data-contact-sale]')).toBeVisible();
    const summaries = faq.locator('summary');
    await summaries.first().press('Enter');
    await expect(faq.locator('details[open] p')).toContainText('100B');
    await summaries.nth(1).press('Space');
    await expect(faq.locator('details[open]')).toHaveCount(1);
    await faq.locator('details[open] a[href="#contact"]').click();
    await expect(contact.locator('[data-contact-sale]')).toBeHidden();
    await expect(contact.locator('#contact-uid')).toBeInViewport();
    await expect(contact.locator('a.btn--discord')).toHaveAttribute('href', DISCORD.profileUrl);
    for (const [field, value] of [['username', DISCORD.username], ['uid', DISCORD.userId]]) {
      const button = contact.locator('[data-profile-copy="' + field + '"]');
      await expect(button).toHaveAccessibleName(/Copy|Copiar/);
      await button.press('Enter');
      await expect.poll(() => page.evaluate(() => window.lastCopy)).toBe(value);
      await expect(button).toHaveClass(/is-copied/);
    }
    await contact.locator('#safety summary').press('Enter');
    await expect(contact.locator('#safety details p')).toBeVisible();
    for (const [i, amount] of [45, 50].entries()) {
      await input.fill(String(amount));
      const price = await page.locator('[data-stack-price]').innerText();
      await expect(faq.locator('.order-comparison dd').nth(i)).toHaveText(price.replace(' USD', ''));
      await expect(request.locator('summary')).toContainText(price);
      await expect(request.locator('[data-contact-stack]')).toHaveAttribute('data-count', amount + 'M');
      await expect(request.locator('[data-contact-stack]')).toHaveAttribute('data-stack-size', 'millions');
      const original = await page.locator('[data-quote-message]').textContent();
      expect(original).toContain(amount + 'B GP');
      await request.locator('button').click();
      await expect.poll(() => page.evaluate(() => window.lastCopy)).toBe(original);
    }
    await faq.locator('[href="#server-quote-title"]').click();
    await expect(input).toHaveValue('50');
    await contact.locator('[href="#sell"]').click();
    await page.locator('#sell-amount').fill('12');
    await expect(contact.locator('[data-contact-sale]')).toBeVisible();
    await expect(contact.locator('h2')).toHaveText(/Sell Impact gold|Vende oro de Impact/);
    await expect(request).toBeHidden();
    await expect(request.locator('[data-final-message]')).toBeEmpty();
    await input.fill('15');
    await expect(contact.locator('[data-contact-sale]')).toBeHidden();
    await expect(request.locator('summary')).toContainText('15B GP');
    await request.locator('summary').press('Enter');
    await expect(request.locator('[data-final-message]')).toHaveText(await page.locator('[data-quote-message]').textContent());
    await page.locator('#sell-amount').fill('20');
    await expect(request).toBeHidden();
    await page.locator('#sell-amount').fill('');
    await expect(contact.locator('[data-contact-sale]')).toBeVisible();
    await expect(request).toBeHidden();
    await expect(request.locator('[data-final-message]')).toBeEmpty();
    // A deliberate return to the calculator restores the buyer's previous amount.
    await faq.locator('[href="#server-quote-title"]').click();
    await expect(input).toHaveValue('15');
    await expect(request).toBeVisible();
    await expect(request.locator('summary')).toContainText('15B GP');
    await expect(request.locator('[data-final-message]')).toBeHidden();
    for (const value of ['4', '2500', '']) {
      await input.fill(value);
      await expect(contact.locator('[data-contact-intro]')).toBeVisible();
      await expect(request).toBeHidden();
      await expect(request.locator('[data-final-message]')).toBeEmpty();
    }
  });

  test(`Impact contact selects the current request when copying fails (${lang})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('Unavailable'); } } });
      document.execCommand = () => false;
    });
    await page.goto(path + '?amount=5#contact');
    const request = page.locator('[data-contact-quote]');
    await expect(request.locator('[data-contact-stack]')).toHaveAttribute('data-count', '5000K');
    await expect(request.locator('[data-contact-stack]')).toHaveAttribute('data-stack-size', 'thousands');
    const message = await page.locator('[data-quote-message]').textContent();
    await request.locator('button').click();
    await expect(request.locator('[data-final-message]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.getSelection().toString().trim())).toBe(message);
  });

  test(`Impact highlights the selected tier and prices a new example on request (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '?amount=45&ref=impact-donator#rates');
    const active = page.locator('#rates tr[aria-current="true"]');
    await expect(active.locator('th')).toContainText('15B');
    await page.locator('[data-price-example="50"]').press('Enter');
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    await expect(page.locator('[data-quote-amount]')).toHaveValue('50');
    await expect(active.locator('th')).toContainText('50B');
    await expect(page).toHaveURL(url => url.searchParams.get('amount') === '50'
      && url.searchParams.get('ref') === 'impact-donator' && url.hash === '#server-quote-title');
    await page.reload();
    await expect(active.locator('th')).toContainText('50B');
    await expect(page.locator('[data-contact-quote] summary')).toContainText(money(60));
    await expect(page.locator('[data-quote-message]')).toContainText('50B GP');
    await page.locator('[data-quote-amount]').fill('4');
    await expect(active).toHaveCount(0);
    await expect(page).toHaveURL(url => !url.searchParams.has('amount'));
    await expect(page.locator('[data-contact-quote]')).toBeHidden();
    await page.locator('[data-quote-amount]').fill('51,25');
    await page.locator('#sell-amount').fill('87');
    await expect(page).toHaveURL(url => url.searchParams.get('amount') === '51.25'
      && url.searchParams.get('ref') === 'impact-donator' && url.searchParams.size === 2);
    await page.locator('#faq summary').last().click();
    await page.locator('#faq details[open] a[href="#contact"]').click();
    await expect(page.locator('[data-contact-sale]')).toBeVisible();
  });

  test(`Impact keeps the next action in view without scrolling on every preset (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [[320, 568], [390, 844], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('[data-impact-preset="15"]').click();
      await expect(page.locator('.impact-quote-actions')).toBeInViewport({ ratio: 1 });
      const y = await page.evaluate(() => scrollY);
      await page.locator('[data-impact-preset="50"]').click();
      expect(await page.evaluate(() => scrollY)).toBe(y);
      await expect(page).toHaveURL(url => !url.search);
      await page.locator('.gold-entry .gold-unit').click();
      await expect(page.locator('[data-quote-amount]')).toBeFocused();
    }
  });

  test(`Impact gear link and game anchor keep the quote (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    await amount.fill('8.5');
    await page.locator('#how-to-order a[href="#guides"]').click();
    await expect(page.locator('#guides h2').first()).toBeInViewport();
    await page.goto(path + '#impact-games');
    const games = page.locator('#impact-games');
    await expect(games.getByRole('heading', { name: /Blackjack.*Flower Poker/ })).toBeInViewport();
    const scene = games.getByRole('img');
    await expect(scene).toBeInViewport();
    await scene.evaluate(image => image.decode());
    await expect(amount).toHaveValue('8.5');
  });

  test(`Impact gear example prices only the missing GP (${lang})`, async ({ page }) => {
    await page.goto(path + '#guides');
    const example = page.locator('#guides [data-buy-example]');
    await expect(page.locator('#guides .gold-decision')).toContainText(money(20.25));
    const amount = page.locator('[data-quote-amount]');
    await expect(example).toContainText('12B');
    await expect(amount).toHaveValue('');
    await example.click();
    await expect(page).toHaveURL(url => url.hash === '#server-quote-title');
    await expect(amount).toHaveValue('12');
    await expect(page.locator('[data-stack-price]')).toContainText(money(24));
    await expect(example).not.toContainText('12B');
    await amount.fill('');
    await expect(example).toContainText('12B');
  });

  test(`Impact presets and manual amounts keep the exact quote behind the short stack (${lang})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.copiedRequest = text; },
      } });
    });
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const unit = page.locator('.gold-entry .gold-unit');
    const copy = page.locator('[data-copy-target="server-quote-message"]');
    const contact = page.locator('[data-quote-contact]');
    const stack = page.locator('[data-token-stack]');
    const total = page.locator('[data-token-total]');
    const price = page.locator('[data-stack-price]');
    const perB = page.locator('[data-stack-rate]');
    const message = page.locator('[data-quote-message]');

    // The initial illustration must not create a request for the example amount.
    await expect(amount).toHaveValue('');
    await expect(amount).toHaveAttribute('inputmode', 'decimal');
    await expect(page.locator('#quote-help')).toContainText(/5.*2[.,]?147\s*B/i);
    await expect(page.locator('#quote-help')).toContainText(/3\s*decim/i);
    await expect(page.locator('.gold-calculator select')).toHaveCount(0);
    await expect(unit).toBeVisible();
    await expect(unit).toHaveText('B GP');
    await expect(contact).toBeHidden();
    await expect(copy).toBeDisabled();
    await expect(message).toBeEmpty();
    await expect(stack).toBeVisible();
    await expect(stack).toHaveText('5000K');
    await expect(page.locator('[data-stack-amount]')).toContainText('5B GP');
    await expect(price).toHaveText(money(10) + ' USD');
    await expect(perB).toContainText(rateText(2));
    await expect(page.locator('[data-impact-preset]')).toHaveCount(presets.length);
    for (const { value, rate, usd } of presets) {
      await page.locator(`[data-impact-preset="${value}"]`).click();
      await expect(amount).toHaveValue(String(value));
      await expect(contact).toBeVisible();
      await expect(total).toContainText(tokens(value * 1_000_000));
      await expect(price).toHaveText(money(usd) + ' USD');
      await expect(perB).toContainText(rateText(rate));
      await expect(message).toContainText(`${value}B GP`);
      await expect(message).toContainText(money(usd) + ' USD');
    }

    await amount.fill(lang === 'es-ES' ? '15,251B' : '15.251B');
    await expect(unit).toHaveText(/^(?:B )?GP$/);
    await expect(stack).toHaveText('15M');
    await expect(total).toContainText(tokens(15_251_000));
    await expect(price).toHaveText(money(20.59) + ' USD');
    const fractionalOrder = lang === 'es-ES' ? '15,251B GP' : '15.251B GP';
    await expect(message).toContainText(fractionalOrder);
    await expect(message).toContainText(money(20.59) + ' USD');
    await copy.click();
    const copied = await page.evaluate(() => window.copiedRequest);
    expect(copied).toBe(await message.textContent());
    expect(copied.replace(fractionalOrder, '').replace(money(20.59), '')).not.toMatch(/\d|equival|token/i);

    // A fourth decimal must invalidate the previous quote, even when it is zero.
    await amount.fill('15.2510B');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(message).toBeEmpty();
    await expect(contact).toBeHidden();
    await expect(copy).toBeDisabled();
    await expect(total).toBeEmpty();
  });

  test(`Impact prices the whole order before rounding the total to cents (${lang})`, async ({ page }) => {
    await page.goto(path + '?amount=25B');
    const amount = page.locator('[data-quote-amount]');
    const price = page.locator('[data-stack-price]');
    const perB = page.locator('[data-stack-rate]');
    const message = page.locator('[data-quote-message]');
    await expect(amount).toHaveValue('25B');
    await expect(price).toHaveText(money(33.75) + ' USD');
    await expect(perB).toContainText(rateText(1.35));
    await expect(message).toContainText('25B GP');
    await expect(message).toContainText(money(33.75) + ' USD');

    // One 0.001B step below each breakpoint must retain the previous rate.
    for (const [value, rate, usd] of [
      ['14.999', 2, 30],
      ['49.999', 1.35, 67.50],
      ['50', 1.20, 60],
      ['99.999', 1.20, 120],
      ['100.005', 1, 100.01],
      ['2146.999', 1, 2147],
      ['2147', 1, 2147],
    ]) {
      await amount.fill(value + 'B');
      await expect(page.locator('[data-stack-amount]')).toHaveText((lang === 'es-ES' ? value.replace('.', ',') : value) + 'B GP');
      await expect(price).toHaveText(money(usd) + ' USD');
      await expect(perB).toContainText(rateText(rate));
      await expect(message).toContainText((lang === 'es-ES' ? value.replace('.', ',') : value) + 'B GP');
      await expect(message).toContainText(money(usd) + ' USD');
    }

    await amount.fill('4.999B');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(amount).toHaveAttribute('data-validated-amount', '');
    await expect(page.locator('[data-quote-error]')).toContainText(lang === 'es-ES' ? /mínim.*5\s*B/i : /minimum.*5\s*B/i);
    await expect(price).toBeEmpty();
    await expect(perB).toBeEmpty();
    await expect(message).toBeEmpty();
    await expect(page.locator('[data-quote-contact]')).toBeHidden();
    await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
    await amount.fill('5');
    await expect(price).toHaveText(money(10) + ' USD');
    await expect(page.locator('[data-quote-error]')).toBeEmpty();
    await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeEnabled();
  });

  test(`Impact keeps the entered amount until the buyer chooses a cheaper tier (${lang})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const offer = page.locator('[data-better-tier]');
    const price = page.locator('[data-stack-price]');
    const message = page.locator('[data-quote-message]');
    await expect(offer).toBeHidden();
    await amount.fill('10');
    await expect(offer).toBeHidden();
    await amount.fill('10.125');
    await expect(offer).toContainText(lang === 'es-ES' ? 'Mismo precio' : 'Same price');
    await expect(price).toHaveText(money(20.25) + ' USD');
    await amount.fill('4');
    await expect(offer).toBeHidden();
    await expect(message).toBeEmpty();
    await amount.fill('24');
    await expect(offer).toBeHidden();
    for (const [value, usd, next, nextUsd] of [
      [14, 28, 15, 20.25],
      [49, 66.15, 50, 60],
      [99, 118.80, 100, 100],
    ]) {
      await amount.fill(String(value));
      await expect(offer).toBeVisible();
      await expect(amount).toHaveValue(String(value));
      await expect(price).toHaveText(money(usd) + ' USD');
      await expect(message).toContainText(value + 'B GP');
      await offer.click();
      await expect(amount).toHaveValue(String(next));
      await expect(price).toHaveText(money(nextUsd) + ' USD');
      await expect(message).toContainText(next + 'B GP');
      await expect(offer).toBeHidden();
    }
    await page.goto(path + '?amount=0');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-quote-error]')).toContainText('5B');
    await expect(price).toBeEmpty();
    await expect(message).toBeEmpty();
  });

  test(`Impact platinum tokens use SpawnPK stack thresholds and colors (${lang})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const stack = page.locator('[data-token-stack]');
    // Stack thresholds depend on the number of tokens, not GP or USD.
    for (const [raw, count, label, size] of [
      ['5B', 5_000_000, '5000K', 'thousands'],
      ['9.999B', 9_999_000, '9999K', 'thousands'],
      ['10B', 10_000_000, '10M', 'millions'],
      ['2146.999B', 2_146_999_000, '2146M', 'millions'],
      ['2147B', 2_147_000_000, '2147M', 'millions'],
    ]) {
      await amount.fill(raw);
      await expect(stack).toHaveText(label);
      await expect(stack).toHaveAttribute('data-stack-size', size);
      await expect(stack).toHaveCSS('color', colors[size]);
      await expect(page.locator('[data-token-total]')).toContainText(tokens(count));
    }
  });

  test(`Impact accepts only billions and preserves every GP across languages (${lang})`, async ({ page }) => {
    await page.goto(path);
    const input = page.locator('[data-quote-amount]');
    const unit = page.locator('.gold-entry .gold-unit');
    const msg = page.locator('[data-quote-message]');
    await input.fill(lang === 'es-ES' ? '5,5' : '5.5');
    await expect(unit).toHaveText('B GP');
    await expect(msg).toContainText(lang === 'es-ES' ? '5,5B GP' : '5.5B GP');
    await expect(page.locator('[data-token-stack]')).toHaveText('5500K');
    for (const invalid of [
      '2147.001B', '2148', '5.0001B', '5,0001B', '5.0000B',
      '5000M', '500K', '5T', '10000', '2500000', '-4', '0', '1', '4,99B', '2e6', '5.000001001B', '5.0000010011B',
      '5,', '1,234.5B', '3,250,000', '1'.repeat(36),
    ]) {
      await input.fill(invalid);
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('data-validated-amount', '');
      await expect(page.locator('[data-quote-error]')).toBeVisible();
      await expect(msg).toBeEmpty();
      await expect(page.locator('[data-quote-contact]')).toBeHidden();
      await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
      await expect(page.locator('[data-stack-price]')).toBeEmpty();
      await expect(page.locator('[data-stack-rate]')).toBeEmpty();
      await expect(page.locator('[data-token-total]')).toBeEmpty();
    }
    await input.fill('15,251B');
    await expect(input).toHaveAttribute('data-validated-amount', '15.251');
    await expect(msg).toContainText(lang === 'es-ES' ? '15,251B GP' : '15.251B GP');
    await page.locator('.language-trigger').click();
    const other = lang === 'en-US' ? 'es' : 'en';
    await page.locator(`.language-option[data-language-code="${other}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    await expect(input).toHaveValue('15.251');
    await expect(unit).toHaveText('B GP');
    await expect(msg).toContainText(other === 'es' ? '15,251B GP' : '15.251B GP');
    await expect(page.locator('[data-token-total]')).toContainText((15_251_000).toLocaleString(other));
  });

  test('Impact disables orders for invalid linked amounts (' + lang + ')', async ({ page }) => {
    for (const raw of ['2147.001B', '5.0001B']) {
      await page.goto(path + '?amount=' + raw);
      await expect(page.locator('[data-quote-amount]')).toHaveAttribute('data-validated-amount', '');
      await expect(page.locator('[data-quote-message]')).toBeEmpty();
      await expect(page.locator('[data-quote-contact]')).toBeHidden();
      await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
    }
  });

  test(`Impact preserves calculator and stock links from the public page (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#impact-order-message');
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    await page.locator('[data-quote-amount]').fill('50');
    await page.goto(path + '#source');
    const supply = page.locator('#rates #source');
    await expect(supply).toBeInViewport();
    await supply.locator('a[href="#sell"]').click();
    await expect(page.locator('#sell h2')).toBeInViewport();
    await expect(page.locator('#sell-amount')).toHaveValue('');
    await expect(page.locator('[data-quote-amount]')).toHaveValue('50');
    await expect(page.locator('[data-action="discord-sell-impact"]')).toHaveAccessibleName(
      lang === 'es-ES' ? 'Abrir perfil de Discord' : 'Open Discord profile'
    );
  });

  test(`Impact rate examples stay readable without JavaScript (${lang})`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 700 } });
    try {
      await page.goto(path);
      await expect(page.locator('.copy-btn:visible')).toHaveCount(0);
      await page.locator('#faq summary').first().click();
      await expect(page.locator('#faq details[open] p')).toContainText('100B');
      await expect(page.locator('#contact a.btn--discord')).toHaveAttribute('href', DISCORD.profileUrl);
      await expect(page.locator('#contact-uid')).toHaveText(DISCORD.userId);
      await expect(page.locator('#contact [data-contact-quote]')).toBeHidden();
      await expect(page.locator('.impact-quote-actions [data-quote-contact]')).toBeVisible();
      await expect(page.locator('[data-quote-next]')).toBeHidden();
      await expect(page.locator('[data-price-example][href]')).toHaveCount(0);
      await expect(page.locator('[data-stack-price]')).toBeVisible();
      await expect(page.locator('.gold-presets')).toBeHidden();
      await expect(page.locator('[data-stack-price]')).toHaveText(money(10) + ' USD');
      await expect(page.locator('[data-stack-rate]')).toContainText(rateText(2));
      const rows = page.locator('#rates table tbody tr');
      await expect(rows).toHaveCount(presets.length);
      for (const { value, rate, usd } of presets) {
        const amount = page.locator('th, td').filter({ hasText: new RegExp(`^\\s*${value}\\s*B\\b`, 'i') });
        const row = rows.filter({ has: amount });
        await expect(row).toBeVisible();
        await expect(row).toContainText(money(rate));
        await expect(row).toContainText(money(usd));
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    } finally {
      await page.close();
    }
  });
}

test('Impact loads just the Fight Caves, the Jad encounter and its own inventory sprite', async ({ page }) => {
  for (const width of [320, 390, 980, 981, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/impact-gold.html');
    await page.evaluate(() => document.fonts.ready);
    const requests = await page.evaluate(() => performance.getEntriesByType('resource').map(r => new URL(r.name).pathname));
    const desktop = width > 980;
    const scene = '/assets/img/heroes/impact-fight-caves' + (desktop ? '' : '-960') + '.webp';
    const dense = await page.evaluate(() => devicePixelRatio > 1.25);
    const party = '/assets/images/impact-raiders' + (desktop && dense ? '' : '-456') + '.webp';
    const preload = page.locator('link[rel="preload"][as="image"]');
    await expect(preload).toHaveAttribute('href', '/assets/img/heroes/impact-fight-caves.webp');
    await expect(preload).toHaveAttribute('media', '(min-width: 981px)');
    expect(requests.filter(url => /\/img\/heroes\/|rsps-adventure-background|impact-raiders/.test(url)).sort())
      .toEqual([party, scene]);
    expect(requests.filter(url => /\/inventory\/|impact-platinum-tokens|roat-pk-points|cash-bag-/.test(url)))
      .toEqual(['/assets/inventory/impact-platinum-tokens.png']);
    await expect(page.locator('[data-token-stack]')).toHaveCSS('font-family', /Spk Inventory/);
    expect(await page.evaluate(() => document.fonts.check('16px "Spk Inventory"', '0123456789KM'))).toBe(true);
  }
});

test('Impact keeps the party on the bridge when the calculator opens', async ({ page }) => {
  for (const path of ['/impact-gold.html', '/es/impact-gold.html']) {
    for (const width of [390, 981, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const start = await checkHeroLayout(page);
      await page.fill('[data-quote-amount]', '15.25');
      await page.locator('.request-preview summary').click();
      expect(await checkHeroLayout(page)).toEqual(start);
    }
  }
});
