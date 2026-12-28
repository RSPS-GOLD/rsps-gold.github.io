import { test, expect } from '@playwright/test';
import { checkHeroLayout } from './hero-layout.mjs';
import { DISCORD, formatPublishedRate } from '../../src/data/site.mjs';

const minimumUnits = 5;
const presets = [
  [5, 9, 45, '5T to under 20T'],
  [20, 8, 160, '20T to under 50T'],
  [50, 7.50, 375, '50T to under 100T'],
  [100, 7, 700, '100T+'],
];
const colors = {
  small: 'rgb(255, 255, 0)',
  thousands: 'rgb(255, 255, 255)',
  millions: 'rgb(0, 255, 128)',
};

for (const [locale, path] of [['en', '/spawnpk-gold.html'], ['es', '/es/spawnpk-gold.html']]) {
  const spanish = locale === 'es';
  const bagLabel = spanish ? 'bolsas de 100M' : '100M cash bags';
  const unitText = spanish ? '1T = 10.000 bolsas de 100M' : '1T = 10,000 × 100M Cash Bags';
  const money = price => '$' + price.toLocaleString(locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
  });

  async function checkQuote(page, trillions, rate, price) {
    await expect(page.locator('#spawnpk-estimate-value')).toBeVisible();
    await expect(page.locator('#spawnpk-estimate-value')).toHaveText(`${trillions}T · ${money(price)}`);
    await expect(page.locator('#spawnpk-rate')).toHaveText(money(rate) + (spanish ? ' por 1T' : ' per 1T'));
    await expect(page.locator('#spawnpk-bag-total')).toHaveText((trillions * 10_000).toLocaleString(locale) + ' × ' + bagLabel);
  }

  async function checkTable(page) {
    const rows = page.locator('#spk-price-list tbody tr');
    const usd = value => '$' + value.toFixed(2).replace('.', spanish ? ',' : '.');
    await expect(rows).toHaveCount(presets.length);
    for (const [i, [quantity, rate, total, range]] of presets.entries()) {
      const row = rows.nth(i);
      await expect(row).toBeVisible();
      await expect(row.locator('th[scope="row"]')).toHaveText(spanish ? range.replace(' to under ', ' a menos de ') : range);
      const bags = (quantity * 10_000).toLocaleString(locale) + (spanish ? ' bolsas' : ' Cash Bags');
      await expect(row.locator('td')).toHaveText([usd(rate), quantity + 'T = ' + usd(total) + ' ' + bags]);
    }
  }

  async function checkMessage(page, trillions) {
    const message = (await page.locator('#spawnpk-order-message').textContent()).trim();
    expect(message).toContain(DISCORD.username);
    expect(message).toContain('SpawnPK');
    expect(message).not.toContain('$');
    expect(message).toMatch(spanish ? /\bcomprar\b/i : /\bbuy\b/i);
    expect(message.match(/\b\d+(?:[.,]\d+)?T\b/g)).toEqual([trillions + 'T']);
    return message;
  }

  async function checkRequest(page, trillions) {
    const message = await checkMessage(page, trillions);
    await expect(page.locator('#spawnpk-final-message')).toHaveText(message);
    await expect(page.locator('#spawnpk-example-label')).toBeHidden();
    return message;
  }

  test(`SpawnPK keeps the 10T illustration separate from a selected order (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('#spawnpk-amount');
    const selected = page.locator('[data-spawnpk-amount][aria-pressed="true"]');
    await expect(amount).toHaveValue('');
    await expect(amount).toHaveAttribute('placeholder', '10');
    await expect(amount).toHaveAttribute('inputmode', 'decimal');
    await expect(page.locator('#spk-amount-limit')).toContainText(/5.*2[.,]?147\s*T/i);
    await expect(page.locator('#spk-amount-limit')).toContainText(/3\s*decim/i);
    await expect(selected).toHaveCount(0);
    await expect(page.locator('#spk-price-list [aria-current]')).toHaveCount(0);
    await expect(page.locator('[data-spawnpk-amount]')).toHaveText(['5T', '20T', '50T', '100T']);
    async function checkExample() {
      await expect(amount).toHaveAttribute('data-validated-amount', '');
      await expect(amount).toHaveAttribute('aria-invalid', 'false');
      await expect(page.locator('#spawnpk-amount-error')).toBeHidden();
      await expect(page.locator('#spawnpk-example-label')).toBeVisible();
      await expect(page.locator('#spawnpk-example-label')).toHaveText(spanish ? 'Ejemplo' : 'Example');
      await expect(page.locator('#spawnpk-request-hint')).toBeVisible();
      await expect(page.locator('#spawnpk-preview-toggle')).toBeHidden();
      await expect(page.locator('#spawnpk-order-message')).toBeEmpty();
      await expect(page.locator('#spawnpk-final-message')).toBeEmpty();
      await expect(page.locator('#spawnpk-final-help')).toBeVisible();
      await expect(page.locator('.spk-change')).toHaveText(spanish ? 'Elegir cantidad' : 'Choose amount');
      await expect(page.locator('#spk-rates .gold-quote-actions a')).toBeVisible();
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:disabled')).toHaveCount(2);
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:visible')).toHaveCount(0);
      await expect(selected).toHaveCount(0);
      await checkQuote(page, 10, 9, 90);
    }
    await checkExample();
    await amount.fill('10');
    await checkQuote(page, 10, 9, 90);
    await checkRequest(page, 10);
    await expect(page.locator('.spk-change')).toHaveText(spanish ? 'Cambiar cantidad' : 'Change amount');
    await expect(page.locator('[data-copy-target="spawnpk-order-message"]:enabled')).toHaveCount(2);
    await page.locator('#spawnpk-preview-toggle').click();
    await amount.clear();
    await checkExample();
    for (const [value, rate, total] of presets) {
      await page.locator(`[data-spawnpk-amount="${value}"]`).click();
      await expect(amount).toHaveValue(String(value));
      await expect(selected).toHaveText(value + 'T');
      await checkQuote(page, value, rate, total);
      await checkRequest(page, value);
      await expect(page.locator('[data-better-tier]')).toBeHidden();
    }
  });

  test(`SpawnPK counts 100M bags and prices the exact quantity in T (${locale})`, async ({ page }) => {
    await page.goto(path);
    const amount = page.locator('#spawnpk-amount');
    const stack = page.locator('#spawnpk-bag-stack');
    await expect(stack).toBeVisible();
    await expect(page.locator('#spk-gold-unit')).toHaveText(unitText);
    // Check both sides of stack and rate boundaries, including the half-cent at 50.002T.
    for (const [trillions, rate, total, label, size] of [
      [5, 9, 45, '50000', 'small'],
      [9, 9, 81, '90000', 'small'],
      [9.999, 9, 89.99, '99990', 'small'],
      [10, 9, 90, '100K', 'thousands'],
      [19.999, 9, 179.99, '199K', 'thousands'],
      [49.999, 8, 399.99, '499K', 'thousands'],
      [50.002, 7.50, 375.02, '500K', 'thousands'],
      [51, 7.50, 382.50, '510K', 'thousands'],
      [99.999, 7.50, 749.99, '999K', 'thousands'],
      [100, 7, 700, '1000K', 'thousands'],
      [999, 7, 6993, '9990K', 'thousands'],
      [999.999, 7, 6999.99, '9999K', 'thousands'],
      [1000, 7, 7000, '10M', 'millions'],
      [1001, 7, 7007, '10M', 'millions'],
      [2146.999, 7, 15028.99, '21M', 'millions'],
      [2147, 7, 15029, '21M', 'millions'],
    ]) {
      await amount.fill(String(trillions));
      await expect(stack).toHaveText(label);
      await expect(stack).toHaveAttribute('data-stack-size', size);
      await expect(stack).toHaveCSS('color', colors[size]);
      await checkQuote(page, trillions, rate, total);
      await checkRequest(page, trillions);
    }
  });

  test(`SpawnPK offers cheaper totals without changing the requested T until clicked (${locale})`, async ({ page }) => {
    await page.goto(path + '?amount=19T');
    const field = page.locator('#spawnpk-amount');
    const offer = page.locator('[data-better-tier]');
    await expect(field).toHaveValue('19');
    await expect(offer).toBeVisible();
    for (const [value, rate, price, next, nextRate, nextPrice] of [
      [19, 9, 171, 20, 8, 160],
      [49, 8, 392, 50, 7.50, 375],
      [99, 7.50, 742.50, 100, 7, 700],
    ]) {
      await field.fill(String(value));
      await checkQuote(page, value, rate, price);
      await checkRequest(page, value);
      await expect(offer).toContainText(next + 'T');
      await expect(offer).toContainText(money(nextPrice));
      await expect(offer).toContainText((spanish ? 'Ahorra ' : 'Save ') + money(price - nextPrice));
      await offer.click();
      await expect(field).toHaveValue(String(next));
      await checkQuote(page, next, nextRate, nextPrice);
      await checkRequest(page, next);
      await expect(offer).toBeHidden();
    }
    for (const value of ['17', '46', '93', '1000']) {
      await field.fill(value);
      await expect(offer).toBeHidden();
    }
  });

  test(`SpawnPK clears stale requests and copies the recovered minimum order (${locale})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.copiedRequest = text; },
      } });
    });
    await page.goto(path + '?amount=37');
    const amount = page.locator('#spawnpk-amount');
    const toggle = page.locator('#spawnpk-preview-toggle');
    const preview = page.locator('#spawnpk-order-message');
    const selected = page.locator('[data-spawnpk-amount][aria-pressed="true"]');
    const copy = page.locator('[data-copy-target="spawnpk-order-message"]').last();
    await expect(amount).toHaveValue('37');
    await expect(selected).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(preview).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(preview).toBeVisible();
    await checkRequest(page, 37);

    await amount.fill(String(minimumUnits - 1));
    await expect(amount).toHaveAttribute('data-validated-amount', '');
    await expect(page.locator('#spawnpk-amount-error')).toBeVisible();
    await expect(preview).toHaveText(await page.locator('#spawnpk-amount-error').textContent());
    await expect(page.locator('#spawnpk-final-message')).toBeEmpty();
    await expect(page.locator('#spawnpk-final-help')).toBeVisible();
    await expect(page.locator('#spawnpk-bag-stack')).toBeEmpty();
    await expect(page.locator('#spawnpk-bag-total')).toBeEmpty();
    await expect(page.locator('#spawnpk-estimate-value')).toBeEmpty();
    await expect(page.locator('#spawnpk-rate')).toBeEmpty();
    await expect(page.locator('[data-better-tier]')).toBeHidden();
    await expect(copy).toBeDisabled();

    await page.locator(`[data-spawnpk-amount="${minimumUnits}"]`).click();
    await expect(selected).toHaveText(minimumUnits + 'T');
    await expect(amount).toHaveAttribute('data-validated-amount', String(minimumUnits));
    await expect(page.locator('#spawnpk-final-help')).toBeHidden();
    await expect(page.locator('#spawnpk-final-message')).toBeVisible();
    const request = await checkRequest(page, minimumUnits);
    await expect(preview).toBeHidden();
    await toggle.click();
    await expect(preview).toBeVisible();
    await toggle.click();
    await expect(preview).toBeHidden();
    await copy.click();
    expect(await page.evaluate(() => window.copiedRequest)).toBe(request);
    await expect(copy).toHaveText(await copy.getAttribute('data-copy-success'));
    await page.locator('[data-spawnpk-amount="50"]').click();
    await expect(copy).toHaveText(spanish ? 'Copiar solicitud' : 'Copy request', { timeout: 850 });
    await checkRequest(page, 50);
  });

  test('SpawnPK accepts T only and never replaces an invalid URL with a 10T order (' + locale + ')', async ({ page }) => {
    await page.goto(path + '?amount=25T');
    const field = page.locator('#spawnpk-amount');
    const copy = page.locator('[data-copy-target="spawnpk-order-message"]').first();
    await expect(field).toHaveValue('25');
    await expect(page.locator('.gold-entry .gold-unit')).toHaveText('T');
    await checkRequest(page, 25);
    await checkQuote(page, 25, 8, 200);
    await field.fill('5,5T');
    await checkRequest(page, 5.5);
    await checkQuote(page, 5.5, 9, 49.50);
    for (const raw of [
      '2147.001T', '2148', '4.999T', '5.0001T', '5.0000', '5,0001T', '5B', '5M', '10K', '10TT', '50000',
      '5,', '1,234.5T',
    ]) {
      await field.fill(raw);
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAttribute('data-validated-amount', '');
      await expect(page.locator('#spawnpk-estimate-value')).toBeEmpty();
      await expect(page.locator('#spawnpk-bag-total')).toBeEmpty();
      await expect(page.locator('#spawnpk-bag-stack')).toBeEmpty();
      await expect(copy).toBeDisabled();
      await expect(page.locator('#spawnpk-final-message')).toBeEmpty();
    }
    await field.fill('50t');
    await expect(page.locator('.gold-entry .gold-unit')).toBeHidden();
    await checkRequest(page, 50);
    await checkQuote(page, 50, 7.50, 375);
    for (const raw of ['', '25B', '4', '2147.001T', '5.0001T']) {
      await page.goto(path + '?amount=' + raw);
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#spawnpk-amount-error')).toBeVisible();
      await expect(page.locator('#spawnpk-example-label')).toBeHidden();
      await expect(field).toHaveAttribute('data-validated-amount', '');
      await expect(copy).toBeDisabled();
      await expect(page.locator('#spawnpk-final-message')).toBeEmpty();
      await expect(page.locator('#spawnpk-estimate-value')).toBeEmpty();
    }
  });

  test('SpawnPK copies and carries a three-decimal order across languages (' + locale + ')', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.copiedRequest = text; },
      } });
    });
    await page.goto(path + '?amount=2147T');
    await checkQuote(page, 2147, 7, 15029);
    const amount = page.locator('#spawnpk-amount');
    await amount.fill('5,055T');
    await expect(amount).toHaveAttribute('data-validated-amount', '5.055');
    await checkQuote(page, 5.055, 9, 45.50);
    const request = await checkRequest(page, 5.055);
    await page.locator('[data-copy-target="spawnpk-order-message"]').last().click();
    expect(await page.evaluate(() => window.copiedRequest)).toBe(request);
    const other = spanish ? 'en' : 'es';
    await page.locator('.language-trigger').click();
    await page.locator(`.language-option[data-language-code="${other}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    await expect(amount).toHaveValue('5.055');
    await expect(page.locator('#spawnpk-final-message')).toContainText('5.055T');
    await expect(page.locator('#spawnpk-bag-total')).toContainText((50_550).toLocaleString(other));
  });

  test(`SpawnPK Cash Bag explanation opens from prices and shared links (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#spk-price-list');
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => document.fonts.ready);
    const table = page.locator('#spk-price-list table');
    expect(await table.evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true);
    const counts = table.locator('.spk-bag-count');
    await expect(counts).toHaveCount(presets.length);
    expect(await counts.evaluateAll(rows => rows.every(el =>
      el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))
    ))).toBe(true);
    const example = page.locator('#spk-bag-examples p');
    await page.locator('#spk-price-list a[href="#spk-bag-examples"]').click();
    await expect(example).toBeVisible();
    await expect(example).toContainText((10_000).toLocaleString(locale));
    await expect(example).toContainText(/100K.*10T/);
    await page.reload();
    await expect(example).toBeInViewport();
  });

  test(`SpawnPK legacy Cash Bag links lead to the order calculator (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const hash of ['#cash-bags', '#bag-value']) {
      await page.goto(path + '?amount=37' + hash);
      await expect(page.locator('#spk-rates ' + hash)).toHaveCount(1);
      await expect(page.locator('#spk-gold-unit')).toBeInViewport();
      await expect(page.locator('#spk-count, #spk-convert')).toHaveCount(0);
      await checkRequest(page, 37);
      await checkQuote(page, 37, 8, 296);
    }
  });

  test(`SpawnPK price examples select each tier without reloading (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#spk-price-list');
    const table = page.locator('#spk-price-list');
    const amount = page.locator('#spawnpk-amount');
    const loaded = await page.evaluate(() => performance.timeOrigin);
    await expect(table.locator('a[data-spk-example]')).toHaveCount(presets.length);
    for (const [quantity, rate, total] of presets) {
      const example = table.locator(`a[data-spk-example="${quantity}"]`);
      await expect(example).toHaveAccessibleName(new RegExp((spanish ? 'Calcul' : 'Calculate') + '.*' + quantity + 'T', 'i'));
      const url = new URL(await example.getAttribute('href'), page.url());
      expect(url.pathname + url.search + url.hash).toBe(path + '?amount=' + quantity + '#rates');
      await example.click();
      await expect(page).toHaveURL(url => url.hash === '#rates');
      await expect(amount).toBeInViewport();
      await expect(amount).toHaveValue(String(quantity));
      await expect(page.locator('[data-spawnpk-amount][aria-pressed="true"]')).toHaveText(quantity + 'T');
      await expect(table.locator('tr[aria-current="true"] [data-spk-example]')).toHaveAttribute('data-spk-example', String(quantity));
      await checkQuote(page, quantity, rate, total);
      await checkRequest(page, quantity);
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(loaded);
    }
  });

  test(`SpawnPK final contact follows the latest buy or sell action (${locale})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#spk-sell');
    const buy = page.locator('#contact #spk-contact-buy');
    const sell = page.locator('#contact #spk-contact-sell[data-contact-sale]');
    const title = page.locator('#spk-final-title');
    const sellerTitle = await title.getAttribute('data-seller-title');
    const buyCopy = page.locator('#contact [data-copy-target="spawnpk-order-message"]');
    async function checkSale() {
      await expect(title).toHaveText(sellerTitle);
      await expect(sell).toBeVisible();
      await expect(buy).toBeHidden();
      await expect(buyCopy).toBeHidden();
      await expect(page.locator('#spawnpk-final-message')).toBeHidden();
    }
    await checkSale();
    await page.locator('main a[href="#rates"]:visible').first().click();
    await expect(title).not.toHaveText(sellerTitle);
    await expect(buy).toBeVisible();
    await expect(sell).toBeHidden();
    await page.locator('[data-spk-example="20"]').click();
    await expect(buyCopy).toBeVisible();
    await checkRequest(page, 20);
    await page.locator('#spk-why-buy a[href="#spk-sell"]').click();
    await checkSale();
    await page.locator('[data-spawnpk-amount="50"]').click();
    await expect(buy).toBeVisible();
    await expect(sell).toBeHidden();
    await checkRequest(page, 50);
    await page.locator('#sell-amount').fill('6');
    await expect(page.locator('#sell-message')).toContainText('6T');
    await checkSale();
    // Both forms share the ID card. A seller's verification link must restore the sale.
    await page.locator('#spawnpk-amount').fill('37');
    await expect(buyCopy).toBeVisible();
    await page.locator('#spk-sell a[href="#spk-safety"]').click();
    await expect(page.locator('#spk-user-id')).toBeInViewport();
    await checkSale();
  });

  test('SpawnPK sellers keep their quote when checking reviews (' + locale + ')', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#spk-sell');
    const section = page.locator('#spk-sell');
    const amount = section.locator('#sell-amount');
    const suffix = section.locator('[data-sell-unit]');
    const art = section.locator('.spk-vault');
    await expect(amount).toHaveAccessibleName(/\(T\)/);
    await expect(art).toHaveAttribute('alt', '');
    await expect(art).toHaveAttribute('loading', 'lazy');
    await expect(art).toHaveCSS('pointer-events', 'none');
    await art.scrollIntoViewIfNeeded();
    await art.evaluate(img => img.decode());
    await amount.fill('25T');
    await expect(suffix).toBeEmpty();
    await amount.fill('25');
    await expect(suffix).toHaveText('T');
    await section.locator('a[href="#spk-reputation"]').click();
    await expect(page.locator('#spk-about-title')).toBeInViewport();
    await page.goBack();
    await expect(amount).toHaveValue('25');
    await expect(section.locator('#sell-message')).toContainText(spanish ? '250.000 bolsas de 100M' : '250,000 Cash Bags of 100M');
    for (const width of [320, 980, 981, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const scene = await art.boundingBox();
      const offer = await section.locator('.spk-offer').boundingBox();
      expect(scene.x + scene.width <= offer.x || scene.y >= offer.y + offer.height).toBe(true);
      expect(scene.x).toBeGreaterThanOrEqual(0);
      expect(scene.x + scene.width).toBeLessThanOrEqual(width);
      expect(scene.width / scene.height).toBeCloseTo(2.2, 2);
    }
  });

  test('SpawnPK trade scene keeps the Discord ID and copy button readable (' + locale + ')', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#contact');
    const section = page.locator('#contact');
    const art = section.locator('.spk-exchange img');
    await expect(art).toHaveAttribute('alt', '');
    await expect(art).toHaveAttribute('loading', 'lazy');
    for (const width of [320, 390, 679, 680, 1149, 1150, 1366, 1536, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await section.scrollIntoViewIfNeeded();
      const scene = width < 680 ? 'trade-mobile' : width < 1150 ? 'trade' : 'market';
      await expect.poll(() => art.evaluate(img => img.complete && img.naturalWidth ? img.currentSrc : ''))
        .toContain('cash-bag-' + scene + '.webp');
      const layout = await section.evaluate(async el => {
        await document.fonts.ready;
        const id = el.querySelector('#spk-user-id');
        const text = document.createRange();
        text.selectNodeContents(id);
        const copy = el.querySelector('[data-copy-target="spk-user-id"]').getBoundingClientRect();
        const number = text.getBoundingClientRect();
        return {
          lines: text.getClientRects().length,
          separate: number.right <= copy.left || number.bottom <= copy.top,
          fits: number.left >= 0 && copy.right <= document.documentElement.clientWidth
        };
      });
      expect(layout, 'Discord card at ' + width + 'px').toEqual({ lines: 1, separate: true, fits: true });
    }
  });

  test('SpawnPK shows four illustrated gold uses without clipping the art or copy (' + locale + ')', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#spk-why-buy');
    const section = page.locator('#spk-why-buy');
    const uses = section.getByRole('article');
    await expect(uses).toHaveCount(4);
    for (const [index, item] of ['Dark Korasi', 'Unholy Behemoth', 'Osmumten’s fang (or)', 'Flower Poker'].entries()) {
      const use = uses.nth(index);
      await expect(use.getByRole('heading', { level: 3 })).toBeVisible();
      await expect(use).toContainText(item);
      await expect(use.locator('img').first()).toBeVisible();
    }
    await expect(uses.first().getByRole('img', { name: 'Dark Korasi' })).toHaveAttribute('src', /\/dark-korasi\.webp$/);
    const raids = uses.nth(2);
    await expect(raids).toContainText('Warden pet');
    await expect(raids.getByRole('img', { name: 'Warden pet' })).toBeVisible();
    await expect(raids.getByRole('img', { name: 'Osmumten’s fang (or)' })).toBeVisible();
    await expect(raids.getByRole('link', { name: spanish ? /Compara las ganancias de las raids de SpawnPK/ : 'Compare SpawnPK raid profits' })).toHaveAttribute('href', '/spawnpk-money-making-guide.html#raids');
    for (const width of [320, 390, 768, 981, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await section.scrollIntoViewIfNeeded();
      await section.evaluate(async el => {
        await document.fonts.ready;
        await Promise.all(Array.from(el.querySelectorAll('img'), img => img.decode()));
      });
      expect(await uses.evaluateAll(articles => articles.every(article => {
        const title = article.querySelector('h3').getBoundingClientRect();
        const body = article.querySelector('p').getBoundingClientRect();
        const art = article.querySelector('.spk-art').getBoundingClientRect();
        return article.scrollWidth <= article.clientWidth + 1 && art.right <= title.left + 1 &&
          (art.right <= body.left + 1 || art.bottom <= body.top + 1);
      })), 'Illustrations and text at ' + width + 'px').toBe(true);
    }
  });

  test('SpawnPK anchors and item price table (' + locale + ')', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path + '#gold-source');
    await expect(page.locator('#spk-source p')).toBeVisible();
    await expect(page.locator('#spk-source summary')).toBeInViewport();
    for (const link of ['#spk-amount-limit a', '#spk-fees a']) {
      await expect(page.locator(link)).toHaveAttribute('href', await page.locator('[data-action="discord-hero"]').getAttribute('href'));
    }
    await checkTable(page);
    const sections = ['spk-price-list', 'spk-how', 'spk-why-buy', 'spk-sell', 'spk-faq', 'contact'];
    const ordered = page.locator(sections.map(id => '#' + id).join(','));
    expect(await ordered.evaluateAll(nodes => nodes.map(node => node.id))).toEqual(sections);
    const prices = await page.locator('#spk-price-list').boundingBox();
    const steps = await page.locator('#spk-how').boundingBox();
    expect(steps.x).toBeGreaterThanOrEqual(prices.x + prices.width);
    await page.goto(path + '#spk-payments');
    await expect(page.locator('#spk-faq details#spk-payments[open] summary')).toBeInViewport();
  });

  test.describe(`SpawnPK without JavaScript (${locale})`, () => {
    test.use({ javaScriptEnabled: false });

    test('publishes a readable rate and a clearly marked manual example', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('#spk-rates')).toContainText(formatPublishedRate('spawnPk', { locale }), { useInnerText: true });
      await expect(page.locator('#spk-rates')).toContainText(minimumUnits + 'T', { useInnerText: true });
      await expect(page.locator('#spawnpk-amount')).toBeDisabled();
      await expect(page.locator('#spk-gold-unit')).toHaveText(unitText);
      await expect(page.locator('#spk-count, #spk-convert, [data-spk-example][href]')).toHaveCount(0);
      await expect(page.locator('#spk-how .spk-manual')).toBeVisible();
      await expect(page.locator('#spk-bags .spk-online:visible')).toHaveCount(0);
      await expect(page.locator('.spk-change')).toBeHidden();
      await checkTable(page);
      await checkQuote(page, 10, 9, 90);
      await expect(page.locator('#spawnpk-preview-toggle')).toBeHidden();
      await expect(page.locator('#spawnpk-order-message')).toBeVisible();
      await expect(page.locator('#spawnpk-example-label')).toBeVisible();
      await expect(page.locator('#spawnpk-example-label')).toHaveText(spanish ? 'Ejemplo' : 'Example');
      await expect(page.locator('#spawnpk-request-hint')).toBeHidden();
      await expect(page.locator('#spawnpk-final-message')).toBeHidden();
      await expect(page.locator('#spawnpk-final-help')).toBeVisible();
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:visible')).toHaveCount(0);
      await checkMessage(page, 10);
    });
  });
}

test.describe('SpawnPK high density screens', () => {
  test.use({ deviceScaleFactor: 3, viewport: { width: 390, height: 844 } });

  test('loads only the original resolution duel', async ({ page }) => {
    await page.goto('/spawnpk-gold.html');
    const duels = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(entry => new URL(entry.name).pathname).filter(path => path.includes('spawnpk-barrage')));
    expect(duels).toEqual(['/assets/images/spawnpk-barrage.webp']);
  });
});

test('SpawnPK preloads only the Wilderness and loads the localized sign, duel and Cash Bag once', async ({ page }) => {
  const scene = '/assets/img/heroes/spawnpk-wilderness.webp';
  const duel = '/assets/images/spawnpk-barrage-552.webp';
  const bag = '/assets/inventory/spawnpk-cash-bag.png';
  const earlyScenes = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/\/cash-bag-(trade|market)/.test(path)) earlyScenes.push(path);
  });
  for (const [width, prefix] of [[320, '/es'], [390, ''], [980, ''], [981, '/es'], [1440, ''], [1920, '/es']]) {
    // Resize a blank document so it cannot request a new source for the previous scene.
    await page.goto('about:blank');
    await page.setViewportSize({ width, height: 900 });
    await page.goto(prefix + '/spawnpk-gold.html');
    await checkHeroLayout(page);
    if (width <= 390) {
      const actions = page.locator('.spk-actions .btn');
      await expect(actions).toHaveCount(2);
      for (const button of await actions.all()) {
        const box = await button.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeLessThanOrEqual(72);
      }
      if (width === 390) {
        await expect(actions.first()).toHaveText('Open Discord profile');
        expect((await actions.first().boundingBox()).height).toBeLessThanOrEqual(50);
      }
    }
    const sign = '/assets/images/spawnpk-wilderness-sign' + (prefix ? '-es' : '') + '.webp';
    const signImage = page.locator('.spk-wilderness-sign');
    await expect(signImage).toHaveAttribute('loading', 'lazy');
    await signImage.evaluate(img => img.decode());
    const placement = await signImage.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const intro = document.querySelector('.gold-intro').getBoundingClientRect();
      const card = document.querySelector('.gold-quote-card').getBoundingClientRect();
      return {
        loaded: el.naturalWidth > 0,
        clear: innerWidth > 980 ? rect.left >= intro.right && rect.right <= card.left : rect.top >= card.bottom,
        decorative: el.alt === '' && getComputedStyle(el).pointerEvents === 'none',
      };
    });
    expect(placement).toEqual({ loaded: true, clear: true, decorative: true });
    const preloads = await page.locator('link[rel="preload"][as="image"]').evaluateAll(links =>
      links.filter(link => matchMedia(link.media).matches).map(link => new URL(link.href).pathname));
    expect(preloads).toEqual(width >= 981 ? [scene] : []);
    // Initiated requests include images that are still downloading. Resource
    // timing alone can miss an early request for the below-the-fold bank.
    expect(earlyScenes, 'Unexpected contact image at ' + width + 'px').toEqual([]);
    const requests = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(resource => new URL(resource.name).pathname)
      .filter(path => /\/heroes\/|\/inventory\/|spawnpk-barrage|spawnpk-wilderness-sign|spk-454fe5349f6e|rsps-adventure-background|cash-bag-|platinum-tokens|roat-pk-points/.test(path)));
    expect(requests.sort()).toEqual([scene, sign, duel, bag].sort());
  }
});
