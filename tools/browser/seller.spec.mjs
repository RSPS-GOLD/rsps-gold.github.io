import { test, expect } from '@playwright/test';
import { DISCORD, REPUTATION } from '../../src/data/site.mjs';

const servers = [
  { slug: 'impact', name: 'Impact', unit: 'B', label: 'B GP' },
  { slug: 'roat-pkz', name: 'Roat PKZ', unit: 'M', label: 'M PKP', count: 1_000_000, item: ['PKP', 'PKP'] },
  { slug: 'spawnpk', name: 'SpawnPK', unit: 'T', label: 'T', count: 10_000, item: ['Cash Bags of 100M', 'bolsas de 100M'] },
];
test.use({ viewport: { width: 320, height: 770 }, reducedMotion: 'reduce' });

test('changing language from the seller section preserves only the purchase amount', async ({ page }) => {
  for (const { slug } of servers) {
    const path = '/' + slug + '-gold.html';
    const hash = slug === 'spawnpk' ? '#spk-sell' : '#sell';
    await page.goto(path + '?amount=37' + hash);
    for (const language of ['es', 'en']) {
      await page.fill('#sell-amount', '91.5');
      await page.click('.language-trigger');
      await page.click('.language-option[data-language-code="' + language + '"]');
      const target = (language === 'es' ? '/es' : '') + path;
      await expect(page).toHaveURL(url => url.pathname === target && url.search === '?amount=37' && url.hash === hash);
      await expect(page.locator('.gold-entry input')).toHaveValue('37');
      await expect(page.locator('#sell-amount')).toHaveValue('');
    }
  }
});

for (const es of [false, true]) {
  const lang = es ? 'es' : 'en';
  const url = slug => (es ? '/es/' : '/') + slug + '-gold.html';
  const count = n => n.toLocaleString(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });

  test(`review links stay on the server page and buying actions follow the clipboard result (${lang})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    });
    for (const { slug } of servers) {
      await page.goto(url(slug));
      const hash = slug === 'spawnpk' ? '#spk-reputation' : '#trade-reviews';
      await page.locator('.gold-intro a[href="' + hash + '"]').click();
      await expect(page.locator(hash + ' h2')).toBeInViewport();
      for (const [source, { profileUrl }] of Object.entries(REPUTATION)) {
        await expect(page.locator(hash + ' [data-reputation-link="' + source + '"]')).toHaveAttribute('href', profileUrl);
      }
      const controls = page.locator('.gold-quote-actions');
      const buy = page.locator('.gold-entry input');
      const copy = controls.locator('button');
      const discord = controls.locator('a');
      await expect(copy).toBeDisabled();
      await buy.fill('17');
      await expect(copy).toHaveCSS('background-color', 'rgb(71, 84, 209)');
      await copy.click();
      await expect(controls).toHaveClass(/request-copied/);
      await expect(discord).toHaveCSS('background-color', 'rgb(71, 84, 209)');
      await buy.fill('18');
      await expect(controls).not.toHaveClass(/request-copied/);
      await expect(discord).not.toHaveCSS('background-color', 'rgb(71, 84, 209)');
    }
  });

  test(`seller requests use their own quantities and rates, without leaking amounts (${lang})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => {
          if (!window.allowWrite) throw new Error('Blocked');
          window.copied = text;
        },
      }});
      document.execCommand = () => false;
      window.actions = [];
      window.addEventListener('rspshub:interaction', event => window.actions.push(event.detail));
    });
    for (const { slug, name, unit, label, count: perUnit, item } of servers) {
      await page.goto(url(slug) + '?amount=37');
      const buyer = page.locator('.gold-entry input');
      const input = page.locator('#sell-amount');
      const preview = page.locator('#sell-message');
      const copy = page.locator('[data-action="copy-selling-message"]');
      const discord = page.locator('[data-action="discord-sell-' + slug + '"]');
      await expect(buyer).toHaveValue('37');
      await expect(input).toHaveValue('');
      await expect(copy).toBeHidden();
      const example = { impact: 25, 'roat-pkz': 10, spawnpk: 6 }[slug];
      await expect(page.locator('#sell-step')).toContainText(`${es ? 'Escribe' : 'Enter'} ${example} `);
      await expect(input).toHaveAttribute('placeholder', (es ? 'Ej. ' : 'e.g. ') + example);
      await input.fill(String(example));
      await expect(preview).toContainText(example + label);
      await expect(buyer).toHaveValue('37');
      await expect(discord).toHaveAttribute('href', DISCORD.profileUrl);
      await input.fill(es ? '0.125' + unit : '0,125' + unit);
      await expect(preview).toContainText((es ? '0,125' : '0.125') + label);
      await expect(preview).toContainText(name);
      if (slug === 'impact') {
        await expect(page.locator('[data-sell-unit]')).toHaveText('GP');
        await expect(preview).not.toContainText(/platinum|platino|equivalent/i);
        await expect(preview).toContainText(es ? 'red' : 'network');
        await expect(preview).toContainText(es ? '¿Quién envía primero?' : 'Who sends first?');
        await expect(page.locator('#sell .sale-terms')).toContainText(es ? 'solo en criptomonedas' : 'Crypto payouts only');
      } else {
        await expect(preview).toContainText(count(perUnit / 8) + ' ' + item[Number(es)]);
      }
      await expect(preview).toContainText(es ? 'comisiones' : 'after fees');
      await expect(preview).not.toContainText('$');
      expect(/crypto|cripto/i.test(await preview.innerText())).toBe(['impact', 'spawnpk'].includes(slug));
      const message = await preview.textContent();
      await expect(page.locator('#sell-step')).toContainText(es ? 'No se envía' : 'Nothing is sent');
      const primary = 'rgb(71, 84, 209)';
      await expect(copy).toHaveCSS('background-color', primary);
      await expect(discord).not.toHaveCSS('background-color', primary);
      await copy.click();
      await expect.poll(() => page.evaluate(() => getSelection().toString().trim())).toBe(message);
      await page.evaluate(() => { window.allowWrite = true; });
      await copy.click();
      await expect.poll(() => page.evaluate(() => window.copied)).toBe(message);
      await expect(page.locator('#copy-toast')).toContainText(DISCORD.username);
      await expect(discord).toHaveCSS('background-color', primary);
      await discord.evaluate(link => {
        link.addEventListener('click', event => event.preventDefault(), { once: true });
        link.click();
      });
      const events = await page.evaluate(() => window.actions);
      expect(events.map(e => e.action)).toEqual(expect.arrayContaining([
        'copy-selling-message-failed', 'copy-selling-message-success', 'discord-sell-' + slug,
      ]));
      expect(events.filter(e => e.action.includes('sell')).every(e => e.label === 'sell-' + slug)).toBe(true);
      await buyer.fill('100');
      await expect(preview).toHaveText(message);
      await input.fill('2147');
      if (slug === 'impact') await expect(page.locator('[data-sell-unit]')).toHaveText('B GP');
      await expect(page.locator('.seller-quote')).not.toHaveClass(/request-copied/);
      await expect(preview).toContainText(slug === 'impact' ? '2147B GP' : count(perUnit * 2147));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(buyer).toHaveValue('100');
    }
  });

  test(`Impact sellers can check reviews and verify the Discord ID without losing their offer request (${lang})`, async ({ page }) => {
    await page.goto(url('impact') + '#sell');
    const sell = page.locator('#sell');
    const input = sell.locator('#sell-amount');
    await expect(sell.locator('h2')).toBeInViewport();
    await expect(input).toHaveAccessibleName(/B GP/);
    await input.fill('25B');
    await expect(sell.locator('#sell-message')).toContainText('25B GP');
    await expect(sell.locator('#sell-message')).not.toContainText(/platinum|platino|equivalent/i);
    for (const [hash, target] of [['#trade-reviews', '#reviews-title'], ['#safety', '#contact-uid']]) {
      await sell.locator('a[href="' + hash + '"]').click();
      await expect(page.locator(target)).toBeInViewport({ ratio: 1 });
      await page.goBack();
      await expect(input).toHaveValue('25B');
      await expect(sell.locator('#sell-message')).toContainText('25B GP');
    }
    await page.setViewportSize({ width: 740, height: 390 });
    await sell.locator('a[href="#safety"]').click();
    await expect(page.locator('#contact-uid')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#safety')).toBeFocused();
  });

  test(`Impact follows the latest trade and clipboard choice (${lang})`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    });
    await page.setViewportSize({ width: 740, height: 390 });
    await page.goto(url('impact'));
    const buyer = page.locator('[data-quote-amount]');
    const seller = page.locator('#sell-amount');
    const contact = page.locator('[data-contact-quote]');
    const sale = page.locator('.seller-quote');
    const buy = page.locator('.gold-quote-actions');
    const saleCopy = sale.locator('.copy-btn');
    const saleLabel = await saleCopy.textContent();

    await seller.fill('1,234');
    await buyer.fill('45');
    const better = page.locator('[data-better-tier]');
    await better.evaluate(button => button.scrollIntoView({ block: 'start' }));
    await better.press('Enter');
    const preset = page.locator('[data-impact-preset="50"]');
    await expect(preset).toBeFocused();
    await expect(preset).toBeInViewport();
    await expect(contact).toContainText('50B GP');
    const choice = sale.locator('[data-sell-choice] button').first();
    await choice.evaluate(button => button.scrollIntoView({ block: 'start' }));
    await choice.press('Enter');
    await expect(seller).toBeFocused();
    await expect(seller).toBeInViewport();
    await expect(contact).toBeHidden();
    await expect(contact.locator('[data-final-message]')).toBeEmpty();

    await buyer.fill('55');
    await expect(contact).toContainText('55B GP');
    await saleCopy.click();
    await expect(contact).toBeHidden();
    await expect(sale).toHaveClass(/request-copied/);
    expect(await page.evaluate(() => window.copied)).toBe(await page.locator('#sell-message').textContent());
    await buy.locator('.copy-btn').click();
    await expect(buy).toHaveClass(/request-copied/);
    await expect(contact).toContainText('55B GP');
    await expect(page.locator('#copy-toast')).toContainText('55B GP');
    await expect(sale).not.toHaveClass(/request-copied/);
    await expect(saleCopy).toHaveText(saleLabel);
    await page.locator('[data-profile-copy="uid"]').click();
    await expect(buy).not.toHaveClass(/request-copied/);
    expect(await page.evaluate(() => window.copied)).toBe(DISCORD.userId);
    await expect(page.locator('#copy-toast')).toContainText(es ? 'Vuelve a copiar' : 'Copy your message again');
  });

  test(`seller input clarifies ambiguous quantities and clears stale requests (${lang})`, async ({ page }) => {
    for (const { slug, unit, count: perUnit } of servers) {
      await page.goto(url(slug));
      const input = page.locator('#sell-amount');
      const preview = page.locator('#sell-message');
      const copy = page.locator('[data-action="copy-selling-message"]');
      const choices = page.locator('[data-sell-choice] button');
      await input.fill('25,000');
      await expect(preview).toBeHidden();
      await expect(choices.last()).toBeHidden();
      await choices.first().click();
      await expect(preview).toContainText('25' + unit);
      await input.fill(es ? '12.345' + unit : '12,345' + unit);
      await expect(copy).toBeDisabled();
      await expect(preview).toBeEmpty();
      await expect(page.locator('#sell-error')).toContainText('2147' + unit);
      await expect(choices.last()).toBeHidden();
      await choices.first().click();
      await expect(preview).toContainText((es ? '12,345' : '12.345') + unit);
      await expect(copy).toBeEnabled();
      for (const raw of ['1,234' + unit, '1.500']) {
        await input.fill(raw);
        await expect(preview).toBeHidden();
        await expect(copy).toBeDisabled();
        await expect(choices.first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const decimal = raw.includes(',');
        await choices.nth(decimal ? 0 : 1).click();
        const expected = decimal ? (es ? '1,234' : '1.234') : '1500';
        await expect(preview).toContainText(expected + unit);
        if (perUnit) await expect(preview).toContainText(count(decimal ? 1234 * (perUnit / 1000) : 1500 * perUnit));
        await expect(copy).toBeEnabled();
      }
      for (const bad of ['0','-1','2147.001','2148','1e5','1.1234','12K','12,345,678']) {
        await input.fill(bad);
        if (bad === '2148') await expect(page.locator('#sell-error')).toContainText('2147' + unit);
        if (bad === '1.1234') await expect(page.locator('#sell-error')).toContainText('3 decima');
        await expect(input).toHaveAttribute('aria-invalid','true');
        await expect(preview).toBeEmpty();
        await expect(copy).toBeHidden();
      }
      await input.clear();
      await input.evaluate(el => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text', '1\n2');
        el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      });
      await expect(input).toHaveValue('1 2');
      await expect(copy).toBeDisabled();
      await expect(page.locator('.seller-quote a')).toBeVisible();
    }
  });

  test.describe(`seller fallback (${lang})`, () => {
    test.use({ javaScriptEnabled: false });
    test('provides manual instructions and a direct Discord link without JavaScript', async ({ page }) => {
      for (const { slug, name } of servers) {
        await page.goto(url(slug));
        const panel = page.locator('.seller-quote');
        await expect(panel.locator('[data-sell-manual]')).toBeVisible();
        await expect(panel.locator('[data-sell-manual]')).toContainText(name);
        if (slug === 'impact') {
          await expect(panel.locator('[data-sell-manual]')).toContainText(es ? 'criptomoneda' : 'cryptocurrency');
          await expect(page.locator('#sell .sale-terms')).toContainText(es ? 'solo en criptomonedas' : 'Crypto payouts only');
        }
        await expect(panel.locator('input')).toBeHidden();
        await expect(panel.locator('.copy-btn')).toBeHidden();
        await expect(panel.locator('a')).toHaveAttribute('href', DISCORD.profileUrl);
        await panel.locator('a').click({ trial: true });
      }
    });
  });
}
