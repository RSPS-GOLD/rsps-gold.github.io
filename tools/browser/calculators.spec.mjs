import { test, expect } from '@playwright/test';
import { DISCORD } from '../../src/data/site.mjs';

test('a failed script still leaves the price example and Discord contact usable', async ({page}) => {
  await page.route('**/assets/build/js/*.js', route => route.abort());
  for (const path of ['/impact-gold.html', '/es/roat-pkz-gold.html', '/es/spawnpk-gold.html', '/alora-gold.html']) {
    await page.goto(path);
    const card = page.locator('.server-quote-card');
    const contact = card.locator('a.btn[data-action="discord-profile"]');
    await expect(contact).toBeVisible();
    await expect(contact).toHaveAttribute('href', DISCORD.profileUrl);
    await contact.click({ trial: true });
    if (!path.includes('alora')) await expect(card.locator('[data-stack-price]')).toBeVisible();
    if (path.includes('spawnpk')) {
      await expect(card.locator('#spawnpk-example-label')).toBeVisible();
      await expect(card.locator('#spawnpk-amount')).toHaveValue('');
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:disabled')).toHaveCount(2);
    } else {
      await expect(card.locator('[data-quote-fallback]')).toBeVisible();
      if (path.includes('impact') || path.includes('roat-pkz')) {
        await expect(card.locator('[data-quote-next]')).toBeHidden();
        await expect(page.locator('.gold-intro .copy-handle')).toBeHidden();
        await expect(page.locator('#rates [data-price-example][href]')).toHaveCount(0);
        if (path.includes('roat-pkz')) await expect(page.locator('#currency a[href="#server-quote-title"]')).toBeVisible();
      }
      await expect(card.locator('[data-quote-controls]')).toBeHidden();
      await expect(card.locator('[data-quote-controls] input').first()).toBeDisabled();
    }
  }
});

test('landscape phones can reach every menu link and portrait phones see the estimate', async ({ page }) => {
  for (const path of ['/impact-gold.html', '/es/impact-gold.html', '/roat-pkz-gold.html', '/es/roat-pkz-gold.html']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator('[data-stack-price]')).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 568, height: 320 });
    await page.locator('.site-menu-toggle').click();
    const links = page.locator('.site-header .nav.is-open a');
    await expect(links).toHaveCount(7);
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
    await page.locator('.site-header .nav a[href="#faq"]').click();
    await expect(page.locator('#faq h2')).toBeInViewport();
  }
});

test('loading the calculator keeps the price example in place', async ({ page }) => {
  for (const [url, width] of [['/impact-gold.html', 1440], ['/es/roat-pkz-gold.html', 320]]) {
    await page.setViewportSize({ width, height: 900 });
    let resume;
    const gate = new Promise(resolve => { resume = resolve; });
    const script = '**/assets/build/js/*.js';
    await page.route(script, async route => { await gate; await route.continue(); });
    try {
      await page.goto(url, { waitUntil: 'commit' });
      const quote = page.locator('[data-server-quote]');
      const price = quote.locator('[data-stack-price]');
      await expect(quote.locator('[data-quote-contact]')).toBeVisible();
      await expect(price).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const before = await price.boundingBox();
      const example = await price.innerText();
      resume();
      await expect(quote.locator('[data-quote-amount]')).toBeEnabled();
      await expect(quote.locator('[data-quote-fallback]')).toBeHidden();
      await expect(price).toHaveText(example);
      expect(Math.abs((await price.boundingBox()).y - before.y), url).toBeLessThan(2);
    } finally {
      resume();
      await page.unroute(script);
    }
  }
});

test('the fallback font keeps the full count clear of prices on small screens', async ({page}) => {
  await page.setViewportSize({width:320, height:844});
  await page.route('**/fonts/runescape-small.woff2', route => route.abort());
  for (const path of ['/impact-gold.html?amount=5', '/es/roat-pkz-gold.html?amount=9.999', '/spawnpk-gold.html?amount=999.999']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.gold-stack span')).toBeVisible();
    const metrics = await page.evaluate(() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      return {
        available: bounds('.gold-stack + *').left - bounds('.gold-stack span').right,
        overflow: [...document.querySelectorAll('.gold-presets button')].some(button => button.scrollWidth > button.clientWidth),
      };
    });
    expect(metrics.available, path).toBeGreaterThan(4);
    expect(metrics.overflow, path).toBe(false);
  }
});

test('SpawnPK reserves the final quote layout even with a slow script', async ({page}) => {
  for (const [url, width] of [['/spawnpk-gold.html', 390], ['/es/spawnpk-gold.html', 320], ['/spawnpk-gold.html', 1440]]) {
    await page.setViewportSize({width, height:900});
    let resume;
    const gate = new Promise(resolve => { resume = resolve; });
    await page.route('**/assets/build/js/*.js', async route => { await gate; await route.continue(); });
    await page.goto(url, {waitUntil:'commit'});
    const controls = page.locator('[data-spawnpk-request-controls] #spawnpk-amount');
    const estimate = page.locator('#spawnpk-estimate');
    const actions = page.locator('.spk-request-tools');
    try {
      await expect(controls).toBeDisabled();
      await expect(estimate).toBeVisible();
      const spanish = url.startsWith('/es/');
      await expect(controls).toHaveValue('');
      await expect(estimate.locator('#spawnpk-example-label')).toHaveText(spanish ? 'Ejemplo' : 'Example');
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:disabled')).toHaveCount(2);
      await expect(estimate.locator('[data-stack-price]')).toHaveText(spanish ? '10T · $90,00' : '10T · $90.00');
      await expect(estimate.locator('[data-stack-rate]')).toHaveText(spanish ? '$9,00 por 1T' : '$9.00 per 1T');
      await expect(estimate.locator('.spk-before-fees')).toHaveText(spanish ? 'USD antes de comisiones' : 'USD before payment fees');
      const initial = await estimate.textContent();
      await page.evaluate(() => document.fonts.ready);
      const top = (await actions.boundingBox()).y;
      const cardHeight = (await page.locator('.spk-quote').boundingBox()).height;
      resume();
      await expect(controls).toBeEnabled();
      expect(await estimate.textContent()).toBe(initial);
      expect(Math.abs((await actions.boundingBox()).y - top)).toBeLessThan(2);
      expect(Math.abs((await page.locator('.spk-quote').boundingBox()).height - cardHeight)).toBeLessThan(2);
      await expect(page.locator('[data-copy-target="spawnpk-order-message"]:disabled')).toHaveCount(2);
      await page.waitForLoadState();
    } finally {
      resume();
      await page.unroute('**/assets/build/js/*.js');
    }
  }
});

test('game counts sit on the item and stay clear of each exact quote', async ({ page }) => {
  for (const [slug, amounts] of [
    ['impact', ['5', '9.999', '15', '100', '2146.999B', '2147B']],
    ['roat-pkz', ['5', '9.999', '10', '49.999M', '50', '2146.999M', '2147M']],
    ['spawnpk', ['10', '5', '99', '999', '1000T', '2146.999T', '2147T']],
  ]) {
    await page.goto('/' + slug + '-gold.html');
    await page.evaluate(() => document.fonts.ready);
    const input = page.locator('.gold-entry input');
    await expect(input).toHaveCSS('text-align', 'right');
    const sprite = page.locator('.gold-stack img');
    await expect(sprite).toHaveCSS('image-rendering', 'pixelated');
    expect(await sprite.evaluate(img => [img.naturalWidth, img.naturalHeight])).toEqual([32, 32]);
    await expect(page.locator('.gold-presets button')).toHaveCount(4);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const value of amounts) {
        await input.fill(value);
        const label = page.locator('.gold-stack span');
        await expect(label).toBeVisible();
        const [number, image, exact] = await Promise.all([
          label.boundingBox(), sprite.boundingBox(),
          page.locator('.gold-stack + *').boundingBox(),
        ]);
        const context = [slug, width, value].join(' ');
        expect([image.width, image.height], context).toEqual([64, 64]);
        expect(number.x, context).toBeCloseTo(image.x, 1);
        const units = parseFloat(value) * (slug === 'spawnpk' ? 10_000 : 1_000_000);
        const color = units >= 10_000_000 ? 'rgb(0, 255, 128)' : units >= 100_000 ? 'rgb(255, 255, 255)' : 'rgb(255, 255, 0)';
        await expect(label, context).toHaveCSS('color', color);
        expect(number.x, context).toBeLessThan(image.x + image.width / 4);
        expect(number.x + number.width, context).toBeGreaterThan(image.x);
        expect(number.y, context).toBeLessThan(image.y + image.height / 4);
        expect(number.y + number.height, context).toBeGreaterThan(image.y);
        expect(number.x + number.width + 4, context).toBeLessThan(exact.x);
      }
    }
  }
});

test('quick amounts show the matching inventory count without obscuring the order unit', async ({ page }) => {
  const colors = { small: 'rgb(255, 255, 0)', thousands: 'rgb(255, 255, 255)', millions: 'rgb(0, 255, 128)' };
  const presets = {
    impact: { '5B': '5000K', '15B': '15M', '50B': '50M', '100B': '100M' },
    'roat-pkz': { '5M': '5000K', '10M': '10M', '25M': '25M', '50M': '50M' },
    spawnpk: { '5T': '50000', '20T': '200K', '50T': '500K', '100T': '1000K' },
  };
  for (const [prefix, width] of [['/', 320], ['/es/', 390]]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [slug, amounts] of Object.entries(presets)) {
      await page.goto(prefix + slug + '-gold.html');
      await page.evaluate(() => document.fonts.ready);
      const buttons = page.locator('.gold-presets');
      const result = page.locator('.gold-result .gold-stack');
      const src = await result.locator('img').getAttribute('src');
      await expect(buttons.locator('button')).toHaveText(Object.keys(amounts), { useInnerText: true });
      for (const [name, count] of Object.entries(amounts)) {
        const button = buttons.getByRole('button', { name, exact: true });
        const items = parseInt(name, 10) * (slug === 'spawnpk' ? 10_000 : 1_000_000);
        const es = prefix === '/es/';
        const itemName = slug === 'impact' ? (es ? 'fichas de platino' : 'platinum tokens') : slug === 'roat-pkz' ? 'PKP'
          : es ? 'bolsas de 100M' : '100M cash bags';
        await expect(button).toHaveAccessibleDescription(items.toLocaleString(es ? 'es-ES' : 'en-US') + ' ' + itemName);
        const stack = button.locator('.preset-stack');
        const size = count.endsWith('M') ? 'millions' : count.endsWith('K') ? 'thousands' : 'small';
        await expect(stack).toHaveAttribute('aria-hidden', 'true');
        await expect(stack).toHaveAttribute('data-count', count);
        await expect(stack).toHaveAttribute('data-stack-size', size);
        await expect(stack.locator('img')).toBeVisible();
        await expect(stack.locator('img')).toHaveAttribute('src', src);
        for (const pressed of [false, true]) {
          if (pressed) await button.click();
          await expect(button).toHaveAttribute('aria-pressed', String(pressed));
          const icon = await stack.evaluate(node => {
            const img = node.querySelector('img');
            const style = getComputedStyle(node, '::after');
            const range = document.createRange();
            range.selectNodeContents(node.parentElement);
            range.setStartAfter(node);
            const label = range.getBoundingClientRect();
            const sprite = img.getBoundingClientRect();
            const box = node.parentElement.getBoundingClientRect();
            return {
              content: style.content, color: style.color, pixels: [img.naturalWidth, img.naturalHeight],
              fits: label.width > 0 && label.height > 0 && label.left >= box.left && label.right <= box.right &&
                label.bottom <= box.bottom && (label.top >= sprite.bottom || label.left >= sprite.right),
            };
          });
          expect(icon, [slug, width, name, pressed].join(' ')).toEqual({
            content: JSON.stringify(count), color: colors[size], pixels: [32, 32], fits: true,
          });
        }
        await expect(result.locator('span')).toHaveText(count);
        await expect(result.locator('span')).toHaveCSS('color', colors[size]);
      }
      if (slug === 'impact') {
        await page.locator('.gold-entry input').fill('10B');
        await expect(result.locator('span')).toHaveText('10M');
        await expect(result.locator('span')).toHaveCSS('color', colors.millions);
      }
    }
  }
});

async function changeLanguage(page, code) {
  await page.locator('.language-trigger').click();
  await page.locator('.language-option[data-language-code="' + code + '"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', code);
}

test('pages with a custom SpawnPK background skip the shared scene', async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  for (const path of ['/spawnpk-gold.html', '/es/spawnpk-gold.html', '/spawnpk-money-making-guide.html', '/spawnpk-donator-ranks-guide.html']) {
    await page.goto(path);
    const sharedScene = await page.evaluate(() => performance.getEntriesByType('resource')
      .some(entry => entry.name.includes('rsps-adventure-background')));
    expect(sharedScene, path).toBe(false);
  }
});

test('SpawnPK rejects invalid edits and pastes without silently changing the quantity', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const url of ['/spawnpk-gold.html', '/es/spawnpk-gold.html']) {
    await page.goto(url);
    const field = page.locator('#spawnpk-amount');
    const buttons = page.locator('[data-copy-target="spawnpk-order-message"]');
    await expect(buttons).toHaveCount(2);
    for (const raw of ['5.5000', '2,5', '-10', '2147.001', '2148', '10000', '1e2']) {
      await field.clear();
      await field.pressSequentially(raw);
      await expect(field).toHaveValue(raw);
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#spawnpk-amount-error')).toBeVisible();
      await expect(page.locator('#spawnpk-estimate')).toBeHidden();
      await expect(page.locator('#spawnpk-final-message')).toBeEmpty();
      for (const button of await buttons.all()) await expect(button).toBeDisabled();
    }
    for (const raw of ['10000', '2147.001', '9.1234T', '2.5', '5\n5']) {
      await field.fill('25');
      await field.selectText();
      await page.evaluate(text => navigator.clipboard.writeText(text), raw);
      await field.press('Control+v');
      await expect(field).toHaveValue(raw.replace('\n', ' '));
      await expect(buttons.first()).toBeDisabled();
    }
    await page.locator('[data-spawnpk-amount="50"]').click();
    await expect(field).toHaveValue('50');
    await expect(page.locator('#spawnpk-order-message')).toContainText('50T');
    for (const button of await buttons.all()) await expect(button).toBeEnabled();
  }
});

test('Impact rank quotes preserve exact GP and only show 100% on completion', async ({ page }) => {
  await page.goto('/impact-donator-benefits-guide.html');
  const spent = page.locator('#current-spent-impax');
  const price = page.locator('#price-per-impax');
  const cost = page.locator('#calculator-cost');
  const quote = page.locator('[data-action="impact-guide-to-gold"]');
  const rates = 'impact-gold.html?ref=impact-donator#rates';
  await spent.fill('0');
  await price.clear();
  await price.pressSequentially('2,5m');
  await expect(price).toHaveValue('2,5m');
  await expect(cost).toHaveText('1.25B GP');
  await expect(quote).toHaveAttribute('href', rates);
  await expect(quote).toContainText('5B minimum');
  await price.fill('12m');
  await expect(cost).toHaveText('6B GP');
  await expect(quote).toContainText('6B GP');
  await expect(quote).toHaveAttribute('href', 'impact-gold.html?amount=6&ref=impact-donator#server-quote-title');

  for (const raw of ['1,234m', '1.2.3m', '101m', '-1', '0', '1m2', '1.5']) {
    await price.fill(raw);
    await expect(price).toHaveValue(raw);
    await expect(price).toHaveAttribute('aria-invalid', 'true');
    await expect(quote).toBeHidden();
  }
  await spent.fill('145');
  await expect(page.locator('#calculator-progress')).toHaveAttribute('aria-valuenow', '29');
  await spent.fill('499');
  await price.fill('12m');
  await expect(page.locator('#calculator-progress')).toHaveAttribute('aria-valuenow', '99');
  await expect(page.locator('#calculator-progress-text')).toHaveText('99%');
  await expect(cost).toHaveText('12M GP');
  await expect(quote).toContainText('5B minimum');
  await expect(quote).toHaveAttribute('href', rates);
  await price.fill('1');
  await expect(cost).toHaveText('1 GP');
  await expect(quote).toContainText('5B minimum');
  await expect(quote).toHaveAttribute('href', rates);
  await spent.fill('500');
  await expect(page.locator('#calculator-progress')).toHaveAttribute('aria-valuenow', '100');
  await expect(quote).toBeHidden();
  await spent.fill('499.9');
  await expect(spent).toHaveAttribute('aria-invalid', 'true');
  await expect(quote).toBeHidden();
  await page.locator('#target-impact-rank').selectOption('emperor');
  await spent.fill('0');
  await price.fill('10735000');
  await expect(quote).toHaveAttribute('href', 'impact-gold.html?amount=2147&ref=impact-donator#server-quote-title');
  await price.fill('100m');
  await expect(quote).toHaveAttribute('href', rates);
  await expect(quote.locator('.rank-commerce-button__label')).toHaveText('View Impact prices (2147B maximum)');
});

test('Impact guide links open rates or an exact order without rounding the estimate', async ({ page }) => {
  await page.goto('/impact-donator-benefits-guide.html');
  await page.locator('#current-spent-impax').fill('0');
  const price = page.locator('#price-per-impax');
  const quote = page.locator('[data-action="impact-guide-to-gold"]');
  const label = quote.locator('.rank-commerce-button__label');
  await price.fill('10000000');
  await expect(quote).toHaveAttribute('href', 'impact-gold.html?amount=5&ref=impact-donator#server-quote-title');
  await price.fill('10001000');
  await expect(page.locator('#calculator-cost')).toHaveText('5.0005B GP');
  await expect(label).toHaveText('View Impact prices');
  await expect(quote).toHaveAttribute('href', 'impact-gold.html?ref=impact-donator#rates');
  const ratesUrl = await quote.getAttribute('href');
  await price.fill('10002000');
  await expect(label).toHaveText('Get a quote for 5.001B GP');
  await expect(quote).toHaveAttribute('href', 'impact-gold.html?amount=5.001&ref=impact-donator#server-quote-title');
  const quoteUrl = await quote.getAttribute('href');

  await page.goto(ratesUrl);
  await expect(page.locator('#rates')).toBeInViewport();
  await expect(page.locator('#server-quote-amount')).toHaveValue('');
  await expect(page.locator('[data-quote-error]')).toBeEmpty();
  await page.goto(quoteUrl);
  await expect(page.locator('#server-quote-amount')).toHaveValue('5.001');
  await expect(page.locator('[data-quote-message]')).toContainText('5.001B GP');
  await expect(page.locator('[data-quote-message]')).toContainText('Ref: web-guide-impact-donator');
});

test('language changes carry only the validated quote and approved source', async ({ page }) => {
  await page.goto('/impact-gold.html?amount=340&ref=impact-donator&extra=omit#server-quote-title');
  const amount = page.locator('#server-quote-amount');
  await changeLanguage(page, 'es');
  await expect(amount).toHaveValue('340');
  await expect(page).toHaveURL(/\/es\/impact-gold\.html\?amount=340&ref=impact-donator#server-quote-title$/);
  await amount.fill('25,5B');
  await changeLanguage(page, 'en');
  await expect(amount).toHaveValue('25.5');
  await expect(page.locator('[data-quote-message]')).toContainText('$34.43 USD');
  await page.goto('/roat-pkz-gold.html?ref=unknown');
  await amount.fill('1,234M');
  await changeLanguage(page, 'es');
  await expect(amount).toHaveValue('');
  await expect(page).toHaveURL(/\/es\/roat-pkz-gold\.html$/);
  await page.goto('/spawnpk-gold.html');
  await page.locator('[data-spawnpk-amount="20"]').click();
  await changeLanguage(page, 'es');
  await expect(page.locator('#spawnpk-amount')).toHaveValue('20');
  await expect(page.locator('#spawnpk-order-message')).toContainText('20T');
  await expect(page.locator('#spawnpk-estimate-value')).toContainText('160');
});

test('guide calculations distinguish comma decimals, currency suffixes and counts', async ({ page }) => {
  await page.goto('/spawnpk-money-making-guide.html');
  const net = page.locator('[data-calc-output="net"]');
  await page.locator('#money-gross').fill('1,5b');
  await page.locator('#money-acquisition').fill('2b');
  await page.locator('#money-hours').fill('1,5');
  await expect(net).toHaveText('-500M coins');
  await expect(page.locator('[data-calc-output="per-hour"]')).toHaveText('-333.33M coins');
  for (const [field, invalid] of [['runs', '1.5'], ['failures', '1k'], ['hours', '1m'], ['gross', '1,234b']]) {
    const input = page.locator('#money-' + field);
    await input.fill(invalid);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(net).toHaveText('—');
    await input.clear();
  }

  await page.goto('/spawnpk-donator-ranks-guide.html');
  const donated = page.locator('#current-total-donated');
  await donated.fill('499,99');
  await expect(page.locator('[data-rank-remaining]')).toHaveText('$0.01 remaining');
  await donated.fill('499.999');
  await expect(donated).toHaveAttribute('aria-invalid', 'true');

  await page.goto('/impact-money-making-guide.html');
  await page.locator('#money-session-minutes').fill('30');
  await page.locator('#money-loot-value').fill('1,5b');
  await page.locator('#money-supply-costs').fill('0');
  await page.locator('#money-loss-costs').fill('0');
  await expect(page.locator('#money-gp-hour')).toHaveText('3B GP');
  await page.locator('#money-loot-value').fill('1,234b');
  await expect(page.locator('#money-loot-value')).toHaveAttribute('aria-invalid', 'true');

  await page.goto('/roat-pkz-money-making-guide.html');
  await page.locator('#roat-session-minutes').fill('30');
  await page.locator('#roat-gross').fill('1,5m');
  await expect(page.locator('[data-roat-calc-output="hourly"]')).toHaveText('3M PKP');
  await page.locator('#roat-deaths').fill('1.5');
  await expect(page.locator('#roat-deaths')).toHaveAttribute('aria-invalid', 'true');
});

test('mobile keyboard navigation and Slayer search keep focus and filter state', async ({ page }) => {
  await page.goto('/impact-slayer-guide.html');
  const menu = page.locator('.site-menu-toggle');
  await menu.press('Enter');
  await expect(page.locator('.site-header .nav a').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  const search = page.locator('#slayer-monster-search');
  await search.fill('Bloodveld');
  await search.press('Enter');
  await expect(search).toHaveValue('Bloodveld');
  await expect(page).toHaveURL(/\/impact-slayer-guide\.html$/);
  await expect(page.locator('#slayer-directory-body tr:visible')).toHaveCount(1);
});
