import { test, expect } from '@playwright/test';
import { checkHeroLayout } from './hero-layout.mjs';

const presets = [
  [5, 3.50, 17.50],
  [10, 3.50, 35],
  [25, 3.50, 87.50],
  [50, 3, 150],
];
const colors = {
  thousands: 'rgb(255, 255, 255)',
  millions: 'rgb(0, 255, 128)',
};

test('Roat PKZ preloads the scene and downloads only the matching duel at fractional desktop densities', async ({ browser, baseURL }) => {
  for (const [deviceScaleFactor, asset] of [[1.5, 'roat-pkz-disrupt-544.webp'], [1.7, 'roat-pkz-disrupt.webp']]) {
    const page = await browser.newPage({ baseURL, deviceScaleFactor, viewport: { width: 1280, height: 800 } });
    try {
      await page.goto('/roat-pkz-gold.html');
      const { preloaded, requested } = await page.evaluate(() => ({
        preloaded: [...document.querySelectorAll('link[rel="preload"][as="image"]')]
          .filter(link => matchMedia(link.media).matches).map(link => link.href),
        requested: performance.getEntriesByType('resource')
          .filter(entry => entry.name.includes('roat-pkz-disrupt')).map(entry => entry.name),
      }));
      expect(requested).toEqual([new URL('/assets/images/' + asset, baseURL).href]);
      expect(preloaded).toEqual([new URL('/assets/img/heroes/roatpkz-hero-bg-1600.webp', baseURL).href]);
    } finally {
      await page.close();
    }
  }
});

for (const [locale, path] of [['en-US', '/roat-pkz-gold.html'], ['es-ES', '/es/roat-pkz-gold.html']]) {
  const points = count => count.toLocaleString(locale, { useGrouping: 'always' }) + ' PKP';
  const money = usd => '$' + usd.toLocaleString(locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
  });
  const spanish = locale === 'es-ES';

  async function checkPrice(page, rate, usd) {
    await expect(page.locator('[data-stack-rate]')).toHaveText(money(rate) + (spanish ? ' por 1M' : ' per 1M'));
    await expect(page.locator('[data-stack-price]')).toHaveText(money(usd) + ' USD');
  }

  test(`Roat PKZ presets replace the example with an exact PKP quote (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const stack = page.locator('[data-token-stack]');
    const total = page.locator('[data-token-total]');
    const message = page.locator('[data-quote-message]');

    await expect(amount).toHaveValue('');
    await expect(amount).toHaveAttribute('inputmode', 'decimal');
    await expect(page.locator('#quote-help')).toContainText(/5.*2[.,]?147\s*M/i);
    await expect(page.locator('#quote-help')).toContainText(/3\s*decim/i);
    await expect(page.locator('.gold-calculator select')).toHaveCount(0);
    await expect(page.locator('.gold-entry .gold-unit')).toBeVisible();
    await expect(page.locator('.gold-entry .gold-unit')).toHaveText('M PKP');
    await expect(stack).toBeVisible();
    await expect(stack).toHaveText('10M');
    await expect(total).toHaveText(points(10_000_000));
    await checkPrice(page, 3.50, 35);
    await expect(message).toBeEmpty();
    await expect(page.locator('[data-quote-contact]')).toBeHidden();
    await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
    await expect(page.locator('[data-better-tier]')).toBeHidden();
    await expect(page.locator('[data-roat-preset]')).toHaveText(['5M', '10M', '25M', '50M']);

    for (const [value, rate, usd] of presets) {
      await page.locator(`[data-roat-preset="${value}"]`).click();
      await expect(amount).toHaveValue(String(value));
      await expect(total).toHaveText(points(value * 1_000_000));
      await checkPrice(page, rate, usd);
      await expect(message).toContainText(`${value}M PKP`);
      await expect(message).toContainText(money(usd) + ' USD');
    }
  });

  test(`Roat PKZ prices every point at one rate and rounds only the total (${locale})`, async ({ page }) => {
    await page.goto(path + '?amount=50M');
    const amount = page.locator('[data-quote-amount]');
    const message = page.locator('[data-quote-message]');
    await expect(amount).toHaveValue('50M');
    await checkPrice(page, 3, 150);
    await expect(message).toContainText('50M PKP');
    for (const [value, rate, usd] of [
      ['49.999', 3.50, 175],
      ['50.001', 3, 150],
      ['50.005', 3, 150.02],
      ['2146.999', 3, 6441],
      ['2147', 3, 6441],
    ]) {
      await amount.fill(value + 'M');
      await expect(page.locator('[data-stack-amount]')).toHaveText((spanish ? value.replace('.', ',') : value) + 'M PKP');
      await checkPrice(page, rate, usd);
      await expect(message).toContainText((spanish ? value.replace('.', ',') : value) + 'M PKP');
      await expect(message).toContainText(money(usd) + ' USD');
    }
    await page.goto(path + '?amount=4.999M');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-quote-error]')).toContainText(spanish ? /mínim.*5M PKP/i : /minimum.*5M PKP/i);
    await expect(page.locator('[data-stack-price]')).toBeEmpty();
    await expect(page.locator('[data-stack-rate]')).toBeEmpty();
    await expect(message).toBeEmpty();
    await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
    await amount.fill('5');
    await expect(page.locator('[data-quote-error]')).toBeEmpty();
    await checkPrice(page, 3.50, 17.50);
  });

  test(`Roat PKZ only changes the requested PKP after accepting the 50M offer (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const offer = page.locator('[data-better-tier]');
    const message = page.locator('[data-quote-message]');
    // One 0.001M step changes the rounded total from $149.99 to $150.00.
    await amount.fill('42.855M');
    await checkPrice(page, 3.50, 149.99);
    await expect(offer).toBeHidden();
    await amount.fill('42.856M');
    await checkPrice(page, 3.50, 150);
    await expect(offer).toContainText(spanish ? 'Mismo precio' : 'Same price');
    await amount.fill('45');
    await checkPrice(page, 3.50, 157.50);
    await expect(offer).toContainText(money(7.50));
    await expect(message).toContainText('45M PKP');
    await amount.fill('4');
    await expect(offer).toBeHidden();
    await expect(message).toBeEmpty();
    await amount.fill('49');
    await checkPrice(page, 3.50, 171.50);
    await expect(amount).toHaveValue('49');
    await expect(message).toContainText('49M PKP');
    await expect(offer).toContainText('50M');
    await expect(offer).toContainText(money(150));
    await expect(offer).toContainText((spanish ? 'Ahorra ' : 'Save ') + money(21.50));
    await offer.click();
    await expect(amount).toHaveValue('50');
    await expect(message).toContainText('50M PKP');
    await expect(message).toContainText(money(150) + ' USD');
    await checkPrice(page, 3, 150);
    await expect(offer).toBeHidden();
  });

  test(`Roat PKZ quotes only millions and preserves every PK Point across languages (${locale})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.copiedRequest = text; },
      } });
    });
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const unit = page.locator('.gold-entry .gold-unit');
    const total = page.locator('[data-token-total]');
    const message = page.locator('[data-quote-message]');
    const usd = money(53.38) + ' USD';

    await amount.fill(locale === 'es-ES' ? '15,25M' : '15.25M');
    await expect(unit).toHaveText(/^(?:M )?PKP$/);
    await expect(page.locator('[data-token-stack]')).toHaveText('15M');
    await expect(total).toHaveText(points(15_250_000));
    await expect(page.locator('[data-quote-estimate]')).toContainText(usd);
    const fractionalOrder = spanish ? '15,25M PKP' : '15.25M PKP';
    await expect(message).toContainText(fractionalOrder);
    await expect(message).toContainText(usd);

    await page.locator('[data-copy-target="server-quote-message"]').click();
    const copied = await page.evaluate(() => window.copiedRequest);
    expect(copied).toBe(await message.textContent());
    expect(copied.replace(fractionalOrder, '').replace(usd, '')).not.toMatch(/\d|equival|PKP/i);

    // One more thousand points must survive a language switch even if the USD estimate rounds to the same price.
    await amount.fill(locale === 'es-ES' ? '15,251M' : '15.251M');
    await expect(amount).toHaveAttribute('data-validated-amount', '15.251');
    await expect(total).toHaveText(points(15_251_000));
    await page.locator('[data-copy-target="server-quote-message"]').click();
    expect(await page.evaluate(() => window.copiedRequest)).toContain(spanish ? '15,251M PKP' : '15.251M PKP');
    const other = locale === 'en-US' ? 'es' : 'en';
    await page.locator('.language-trigger').click();
    await page.locator(`.language-option[data-language-code="${other}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    await expect(amount).toHaveValue('15.251');
    await expect(unit).toHaveText('M PKP');
    await expect(message).toContainText(other === 'es' ? '15,251M PKP' : '15.251M PKP');
    await expect(total).toHaveText((15_251_000).toLocaleString(other) + ' PKP');
  });

  test(`Roat PKZ stack thresholds count whole PKP directly (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const stack = page.locator('[data-token-stack]');
    for (const [raw, count, label, size] of [
      ['5M', 5_000_000, '5000K', 'thousands'],
      ['9.999M', 9_999_000, '9999K', 'thousands'],
      ['10M', 10_000_000, '10M', 'millions'],
      ['2146.999M', 2_146_999_000, '2146M', 'millions'],
      ['2147M', 2_147_000_000, '2147M', 'millions'],
    ]) {
      await amount.fill(raw);
      await expect(stack).toHaveText(label);
      await expect(stack).toHaveAttribute('data-stack-size', size);
      await expect(stack).toHaveCSS('color', colors[size]);
      await expect(page.locator('[data-token-total]')).toHaveText(points(count));
    }
  });

  test(`Roat PKZ rejects alternate units, ambiguous amounts and fractional points (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('[data-quote-amount]');
    const message = page.locator('[data-quote-message]');
    await amount.fill(spanish ? '5,5' : '5.5');
    await expect(message).toContainText(spanish ? '5,5M PKP' : '5.5M PKP');
    for (const invalid of [
      '2147.001M', '2148', '5.0001M', '5,0001M', '5.0000M',
      '500K', '5B', '5T', '10000', '15250000', '5.0000001M', '-4', '0', '2e6', '0.099999M', '0.1M', '1M',
      '4.999M', '4.999999M', '5,', '1,234.5M',
    ]) {
      await amount.fill(invalid);
      await expect(amount).toHaveAttribute('aria-invalid', 'true');
      await expect(amount).toHaveAttribute('data-validated-amount', '');
      await expect(page.locator('[data-quote-error]')).toBeVisible();
      await expect(message).toBeEmpty();
      await expect(page.locator('[data-token-total]')).toBeEmpty();
      await expect(page.locator('[data-quote-contact]')).toBeHidden();
      await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
      await expect(page.locator('[data-stack-price]')).toBeEmpty();
      await expect(page.locator('[data-stack-rate]')).toBeEmpty();
    }
  });

  test('Roat PKZ disables orders for invalid linked amounts (' + locale + ')', async ({ page }) => {
    for (const raw of ['2147.001M', '5.0001M']) {
      await page.goto(path + '?amount=' + raw);
      await expect(page.locator('[data-quote-amount]')).toHaveAttribute('data-validated-amount', '');
      await expect(page.locator('[data-quote-message]')).toBeEmpty();
      await expect(page.locator('[data-quote-contact]')).toBeHidden();
      await expect(page.locator('[data-copy-target="server-quote-message"]')).toBeDisabled();
    }
  });

  test(`Roat PKZ budget tips link to the calculator without choosing an amount (${locale})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(path);
    await page.locator('.site-menu-toggle').click();
    const nav = page.locator('.site-header a[href="#currency"]');
    await expect(nav).not.toHaveText(/Trading Post/i);
    await nav.click();
    await expect(page).toHaveURL(/#currency$/);
    await expect(page.locator('#currency h2')).toBeInViewport();
    const tips = page.locator('#currency .roat-goals > li');
    await expect(tips).toHaveText([/\bPK(?:ing)?\b/i, /boss|jefes?/i, /Flower Poker.*Blackjack/is]);
    for (const tip of await tips.all()) {
      await expect(tip).toBeVisible();
      expect(await tip.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
      })).toBe(true);
    }

    const link = page.locator('#currency a[href="#server-quote-title"]');
    const amount = page.locator('[data-quote-amount]');
    const message = page.locator('[data-quote-message]');
    await link.click();
    await expect(page).toHaveURL(/#server-quote-title$/);
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    await expect(amount).toHaveValue('');
    await expect(message).toBeEmpty();
    await expect(page.locator('[data-quote-contact]')).toBeHidden();
    await expect(page.locator('[data-stack-amount]')).toContainText('10M PKP');

    const raw = spanish ? '12,345M' : '12.345M';
    await amount.fill(raw);
    await expect(message).toContainText(raw + ' PKP');
    await link.click();
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    await expect(amount).toHaveValue(raw);
    await expect(page.locator('[data-token-total]')).toHaveText(points(12_345_000));
    await expect(message).toContainText(raw + ' PKP');
    await expect(message).toContainText(money(43.21) + ' USD');
    await expect(message).not.toContainText(/platinum|tokens|GP/i);
    expect(new URL(page.url()).searchParams.has('amount')).toBe(false);
  });

  test(`Roat PKZ contact artwork leaves the buy request and Discord controls clear (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const contact = page.locator('#contact');
    const scene = contact.locator('.roat-camp img');
    const request = contact.locator('[data-contact-quote]');

    async function checkLayout(state) {
      await expect(scene).toBeVisible();
      const issues = await contact.evaluate(section => {
        // The picture reserves the scene. Its non-interactive vignette extends behind the columns.
        const art = section.querySelector('.roat-camp').getBoundingClientRect();
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page overflow');
        for (const item of section.querySelectorAll('h2, p, summary, a, button, .roat-identity')) {
          const rect = item.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          const overlaps = rect.left < art.right && rect.right > art.left && rect.top < art.bottom && rect.bottom > art.top;
          const clipped = item.matches('summary, p') && item.scrollWidth > item.clientWidth + 1;
          if (overlaps || clipped || rect.left < -1 || rect.right > innerWidth + 1) issues.push(item.innerText);
        }
        return issues;
      });
      expect(issues, state).toEqual([]);
    }

    await page.goto(path + '?amount=2146.999M#contact');
    await scene.evaluate(img => Promise.all([img.decode(), document.fonts.ready]));
    for (const width of [320, 620, 621, 980, 981, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await scene.scrollIntoViewIfNeeded();
      await expect(request.locator('[data-final-message]')).toBeHidden();
      await checkLayout(`${width}px collapsed`);
      await request.locator('summary').click();
      await expect(request.locator('[data-final-message]')).toBeVisible();
      await checkLayout(`${width}px expanded`);
      for (const control of await contact.locator('a, button').all()) await control.click({ trial: true });
      await request.locator('summary').click();
    }
  });

  test(`Roat PKZ contact keeps the buyer’s exact price separate from a sale (${locale})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.lastCopy = text; } } });
    });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(path + '#contact');
    const request = page.locator('[data-contact-quote]');
    await expect(request).toBeHidden();
    await page.locator('[data-quote-amount]').fill('8.3');
    await expect(request.locator('summary')).toContainText(money(29.05));
    await expect(request.locator('[data-contact-stack]')).toHaveAttribute('data-count', '8300K');
    await request.locator('button').click();
    const message = await page.locator('[data-quote-message]').textContent();
    await expect.poll(() => page.evaluate(() => window.lastCopy)).toBe(message);
    await page.locator('#sell-amount').fill('7M');
    await expect(page.locator('[data-sell-unit]')).toHaveText('PKP');
    await expect(request).toBeHidden();
    await expect(request.locator('[data-final-message]')).toBeEmpty();
    await expect(page.locator('[data-contact-sale]')).toBeVisible();
    await page.locator('#how-to-order a[href="#discord-id"]').click();
    await expect(page.locator('#contact-uid')).toBeInViewport({ ratio: 1 });
    await expect(request.locator('summary')).toContainText(money(29.05));
    for (const target of ['contact-username', 'contact-uid']) {
      const button = page.locator('#contact [data-copy-target="' + target + '"]');
      await expect(button).toHaveAccessibleName(/Copy|Copiar/);
      await button.click();
      const value = await page.locator('#' + target).textContent();
      await expect.poll(() => page.evaluate(() => window.lastCopy)).toBe(value);
    }
  });

  test(`Roat PKZ linked quotes preserve rate selections and manual edits across reloads (${locale})`, async ({ page }) => {
    await page.goto(path + '?amount=49M&ref=guide');
    const amount = page.locator('[data-quote-amount]');
    await checkPrice(page, 3.50, 171.50);
    await expect(page.locator('.order-comparison dd')).toHaveText([money(171.50), money(150)]);
    await page.locator('[data-price-example="50"]').click();
    await checkPrice(page, 3, 150);
    await expect(page.locator('#rates [aria-current="true"] th')).toHaveText('50M+');
    await page.reload();
    await expect(amount).toHaveValue('50');
    await amount.fill(spanish ? '15,251M' : '15.251M');
    await page.reload();
    await checkPrice(page, 3.50, 53.38);
    await expect(amount).toHaveValue('15.251');
    await amount.fill('2147.001');
    expect(new URL(page.url()).searchParams.has('amount')).toBe(false);
    expect(new URL(page.url()).searchParams.get('ref')).toBe('guide');
    await page.goto(path);
    await page.locator('[data-roat-preset="25"]').click();
    await expect(page.locator('[data-quote-contact]')).toBeInViewport({ ratio: 1 });
    expect(new URL(page.url()).searchParams.has('amount')).toBe(false);
  });

  test(`Roat PKZ restores linked prices, example links and Discord details together (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
    });
    await page.goto(path + '?amount=25#rates');
    const example = page.locator('[data-price-example="50"]');
    const amount = page.locator('[data-quote-amount]');
    const preview = page.locator('[data-final-message]');
    const url = new URL(await example.getAttribute('href'), page.url());
    expect(url.pathname + url.search + url.hash).toBe(path + '?amount=50#server-quote-title');
    await example.click();
    await expect(amount).toHaveValue('50');
    await amount.fill('10');
    await page.locator('[data-copy-target="server-quote-message"]').click();
    await expect(page.locator('.gold-quote-actions')).toHaveClass(/request-copied/);
    await page.goBack();
    await expect(page).toHaveURL(/\?amount=25#rates$/);
    await expect(amount).toHaveValue('25');
    await checkPrice(page, 3.50, 87.50);
    await expect(preview).toContainText('25M PKP');
    await expect(page.locator('.gold-quote-actions')).not.toHaveClass(/request-copied/);
    await page.goForward();
    await expect(amount).toHaveValue('10');
    await checkPrice(page, 3.50, 35);
    await expect(preview).toContainText('10M PKP');
    await page.goto(path);
    await example.click();
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    expect(new URL(page.url()).search).toBe('');
    await checkPrice(page, 3, 150);
  });

  test(`Roat PKZ language switching follows the active trade, including after ID verification (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const other = spanish ? 'en' : 'es';
    const change = async lang => {
      await page.locator('.language-trigger').click();
      await page.locator(`.language-option[data-language-code="${lang}"]`).click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
    };
    await page.goto(path + '?amount=25#sell');
    await page.locator('#sell-amount').fill('8');
    await page.locator('#sell a[href="#safety"]').click();
    await page.locator('#how-to-order a[href="#server-quote-title"]').click();
    await page.goBack();
    await expect(page).toHaveURL(/#safety$/);
    await expect(page.locator('[data-contact-sale]')).toBeVisible();
    await change(other);
    await expect(page).toHaveURL(/\?amount=25#sell$/);
    await expect(page.locator('#sell-amount')).toHaveValue('');
    await page.locator('[data-quote-amount]').fill('50');
    await change(spanish ? 'es' : 'en');
    await expect(page).toHaveURL(/\?amount=50#server-quote-title$/);
    await checkPrice(page, 3, 150);
  });

  test(`Roat PKZ keeps the selected amount and both actions visible in landscape (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [[568, 320], [740, 360], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.locator('[data-roat-preset="50"]').click();
      await expect(page.locator('.gold-presets')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.gold-quote-actions')).toBeInViewport({ ratio: 1 });
    }
  });

  test(`Roat PKZ rates and Discord details reflow with enlarged text (${locale})`, async ({ page }) => {
    for (const width of [320, 981]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path + '?amount=2146.999');
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready;
        // Measure before applying styles so nested text only scales once.
        const sizes = [...document.querySelectorAll('#rates, #rates *, .roat-identity, .roat-identity *')]
          .map(node => [node, parseFloat(getComputedStyle(node).fontSize)]);
        for (const [node, size] of sizes) node.style.fontSize = size * 1.5 + 'px';
        const card = document.querySelector('.roat-identity').getBoundingClientRect();
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('page');
        for (const node of document.querySelectorAll('#rates th, #rates td, .roat-identity .btn, .roat-identity strong')) {
          const r = node.getBoundingClientRect();
          if (!r.width) continue;
          const limit = node.closest('.roat-identity') ? card.right : innerWidth;
          if (r.right > limit + 1 || node.scrollWidth > node.clientWidth + 2) problems.push(node.textContent.trim());
        }
        return problems;
      });
      expect(overflow, `${width}px with 150% text`).toEqual([]);
    }
  });

  test(`Roat PKZ sell links and browser history keep the correct Discord request (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '?amount=25#sell');
    const sale = page.locator('[data-contact-sale]');
    const buy = page.locator('[data-contact-quote]');
    await expect(sale).toBeVisible();
    await expect(buy).toBeHidden();
    await expect(page.locator('#sell-amount')).toHaveValue('');
    await page.locator('#faq a[href="#server-quote-title"]').click();
    await expect(buy).toContainText('25M PKP');
    await expect(buy).toBeVisible();
    await page.goBack();
    await expect(sale).toBeVisible();
    await expect(buy).toBeHidden();
    await page.goForward();
    await expect(buy).toBeVisible();
    await page.locator('.gold-intro a[href="#sell"]').click();
    await expect(sale).toBeVisible();
    await expect(page.locator('[data-quote-amount]')).toHaveValue('25');
    await expect(page.locator('#sell-amount')).toHaveValue('');
  });

  test(`Roat PKZ trade steps keep buyer and seller amounts separate (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '?amount=25#how-to-order');
    const buy = page.locator('#how-to-order');
    const sell = page.locator('#sell');
    await expect(buy.locator('.gold-steps > li')).toHaveCount(3);
    await expect(buy.locator('.roat-manual:visible')).toHaveCount(0);
    await sell.locator('input').fill('8M');
    await expect(sell.locator('#sell-message')).toContainText('8M PKP');
    await expect(page.locator('[data-contact-sale]')).toBeVisible();
    await buy.locator('a[href="#server-quote-title"]').click();
    await expect(page.locator('#server-quote-title')).toBeInViewport();
    await expect(page.locator('[data-quote-amount]')).toHaveValue('25');
    await expect(page.locator('[data-contact-sale]')).toBeHidden();
    await expect(sell.locator('input')).toHaveValue('8M');
    await sell.locator('a[href="#safety"]').click();
    await expect(page.locator('#safety')).toBeInViewport();
    await expect(page.locator('[data-contact-sale]')).toBeVisible();
    await expect(page.locator('[data-contact-quote]')).toBeHidden();
    await buy.locator('a[href="#trade-reviews"]').click();
    await expect(page.locator('#reviews-title')).toBeInViewport();
    expect(new URL(page.url()).search).toBe('?amount=25');
  });

  test(`Roat PKZ rates and budget tips work without JavaScript (${locale})`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 700 } });
    try {
      await page.goto(path);
      await expect(page.locator('[data-quote-amount]')).toBeDisabled();
      await expect(page.locator('[data-stack-price]')).toBeVisible();
      await expect(page.locator('.gold-presets')).toBeHidden();
      await expect(page.locator('[data-stack-amount]')).toContainText('10M PKP');
      await checkPrice(page, 3.50, 35);
      const rows = page.locator('#rates table tbody tr');
      await expect(rows).toHaveCount(2);
      await expect(rows.locator('th[scope="row"]')).toHaveText([spanish ? '5M a menos de 50M' : '5M to under 50M', '50M+']);
      await expect(rows.nth(0).locator('td')).toHaveText([money(3.50), '5M = ' + money(17.50)], { useInnerText: true });
      await expect(rows.nth(1).locator('td')).toHaveText([money(3), '50M = ' + money(150)], { useInnerText: true });
      for (const row of await rows.all()) await expect(row).toBeVisible();
      await expect(page.locator('#currency .roat-goals > li:visible')).toHaveCount(3);
      await expect(page.locator('#how-to-order .roat-online:visible')).toHaveCount(0);
      await page.locator('#how-to-order .btn[href="#rates"]').click();
      await expect(page.locator('#roat-rates-title')).toBeInViewport();
      await page.locator('#currency a[href="#server-quote-title"]').click();
      await expect(page).toHaveURL(/#server-quote-title$/);
      await expect(page.locator('#server-quote-title')).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    } finally {
      await page.close();
    }
  });

  test(`Roat PKZ keeps the Wilderness duel clear of the calculator (${locale})`, async ({ page }) => {
    for (const width of [320, 390, 980, 981, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const currencies = await page.evaluate(() => performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(path => /\/inventory\/|roat-pk-points|impact-platinum-tokens|cash-bag-/.test(path)));
      expect(currencies).toEqual(['/assets/inventory/roat-pk-points.png']);
      const scenes = await page.evaluate(() => performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(url => /-hero-bg-|rsps-adventure-background|roat-pkz-disrupt/.test(url)));
      const dense = await page.evaluate(() => devicePixelRatio >= 1.7);
      const duel = width > 980 && dense ? '/assets/images/roat-pkz-disrupt.webp' : '/assets/images/roat-pkz-disrupt-544.webp';
      const preload = await page.locator('link[rel="preload"][as="image"]').evaluateAll(links =>
        links.filter(link => matchMedia(link.media).matches).map(link => new URL(link.href).pathname));
      const scene = width <= 980 ? '/assets/img/heroes/roatpkz-hero-bg-960.webp' : '/assets/img/heroes/roatpkz-hero-bg-1600.webp';
      expect(preload).toEqual(width > 980 ? [scene] : []);
      expect(scenes.sort(), `${width}px`).toEqual([duel, scene]);
      const { players } = await checkHeroLayout(page);
      expect(Math.min(parseFloat(players[0]), parseFloat(players[1]))).toBeGreaterThan(195);
    }
  });
}
