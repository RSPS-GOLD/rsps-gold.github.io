import { test, expect } from '@playwright/test';
import { pages } from '../../src/data/pages.mjs';
import { SERVER_ORDER, SERVERS, DISCORD, REPUTATION } from '../../src/data/site.mjs';

const quotes = pages.filter(p => p.family.startsWith('commercial-') && p.server !== 'spawnPk');
const amount = '[data-quote-amount]';
const copy = '[data-copy-target="server-quote-message"]';

test('every quote matches its server, currency, price and real clipboard text', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const entry of quotes) {
    const data = SERVERS[entry.server];
    await page.goto(entry.pathname);
    const box = page.locator('[data-server-quote]');
    const contact = box.locator('[data-action="discord-profile"]');
    await expect(contact).toHaveAttribute('href', DISCORD.profileUrl);
    await expect(contact).toBeHidden();
    await expect(page.locator(copy)).toBeDisabled();
    if (entry.server === 'other') {
      await page.fill('[data-quote-server]', '<test>');
      await page.fill('[data-quote-currency]', 'Credits');
      await page.fill(amount, '25M');
      await expect(page.locator(copy)).toBeDisabled();
      await page.fill('[data-quote-server]', 'Sample RSPS');
    }
    if (!data.publishedRate) {
      await page.fill(amount, '25');
      await expect(page.locator(copy)).toBeDisabled();
    }
    const unit = data.currency.units?.short.slice(1) || 'M';
    const quantity = data.tiers ? '15.5' : '2.5';
    await page.fill(amount, quantity.replace('.', ',') + unit);
    await expect(contact).toBeVisible();
    await page.locator('.request-preview summary').click();
    const message = page.locator('[data-quote-message]');
    const expected = await message.innerText();
    expect(expected).toContain(entry.server === 'other' ? 'Sample RSPS' : data.canonicalName);
    expect(expected).toContain(data.currency.canonicalName || 'Credits');
    expect(expected).toContain((entry.language === 'es' ? quantity.replace('.', ',') : quantity) + unit);
    if (data.publishedRate) {
      if (!data.tiers) await expect(box.locator('[data-quote-estimate]')).toContainText('before fees');
      const value = { impact: '20.93', roatPkz: '54.25' }[entry.server] ?? (Number(quantity) * data.publishedRate.usd).toFixed(2);
      expect(expected).toContain('$' + (entry.language === 'es' ? value.replace('.', ',') : value) + ' USD');
    } else {
      expect(expected).not.toContain('$');
      await expect(page.locator('[data-quote-estimate]')).toContainText('Price on request');
    }
    await page.locator(copy).click();
    await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll('\r',''))).toBe(expected);
    await page.fill(amount, '0');
    await expect(page.locator(copy)).toBeDisabled();
    await expect(contact).toBeHidden();
    await expect(message).toBeEmpty();
    await expect(page.locator('[data-quote-error]')).toBeVisible();
  }
});

test('all other order forms enforce the same maximum and precision', async ({ page }) => {
  for (const entry of quotes.filter(p => !SERVERS[p.server].tiers)) {
    const unit = SERVERS[entry.server].currency.units ? 'B' : 'M';
    await page.goto(entry.pathname);
    if (entry.server === 'other') {
      await page.fill('[data-quote-server]', 'Example');
      await page.fill('[data-quote-currency]', 'Coins');
    }
    for (const raw of ['2147', '2146.999', '5,125']) {
      await page.fill(amount, raw + unit);
      await expect(page.locator(copy)).toBeEnabled();
      await expect(page.locator('[data-quote-message]')).toContainText(raw.replace(',', '.') + unit);
    }
    for (const raw of ['2147.001', '2148', '10000', '5.0001', '5,1250', '5,', '1,234.5']) {
      await page.fill(amount, raw + unit);
      await expect(page.locator(amount)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(copy)).toBeDisabled();
      await expect(page.locator('[data-quote-message]')).toBeEmpty();
      await expect(page.locator('[data-quote-estimate]')).toBeEmpty();
    }
  }
});

test('order limits apply to language changes and incoming guide links', async ({ page }) => {
  await page.goto('/roat-pkz-gold.html?amount=25000000');
  await expect(page.locator(amount)).toHaveValue('');
  for (const invalid of ['1,234M','-1M','2B','1e2','25000000','0.0000001M','1.2.3','999999999999999M']) {
    await page.fill(amount, invalid);
    await expect(page.locator(copy)).toBeDisabled();
    await expect(page.locator(amount)).toHaveAttribute('aria-invalid','true');
  }
  await page.fill(amount, '2146,999M');
  await page.locator('.language-trigger').click();
  await page.locator('.language-option[data-language-code="es"]').click();
  await expect(page).toHaveURL(/\/es\/roat-pkz-gold.html\?amount=2146\.999#server-quote-title$/);
  await expect(page.locator(amount)).toHaveValue('2146.999');
  await expect(page.locator('[data-quote-message]')).toContainText('2146,999M PKP');
  await page.goto('/impact-gold.html?amount=2147&ref=impact-donator#server-quote-title');
  await expect(page.locator(amount)).toHaveValue('2147');
  await expect(page.locator('[data-quote-message]')).toContainText('web-guide-impact-donator');
  await expect(page.locator('[data-quote-estimate]')).toContainText('$2,147.00 USD');
  for (const raw of ['20000', '2147.001', '0.000000001']) {
    await page.goto('/impact-gold.html?amount=' + raw + '&ref=impact-donator');
    await expect(page.locator(amount)).toHaveAttribute('data-validated-amount','');
    await expect(page.locator(copy)).toBeDisabled();
    await expect(page.locator('[data-quote-message]')).toBeEmpty();
  }
  await page.goto('/impact-gold.html?amount=0.001&ref=impact-donator');
  await expect(page.locator(amount)).toHaveValue('0.001');
  await expect(page.locator('[data-quote-error]')).toContainText(/5\s*B/);
  await expect(page.locator('[data-quote-message]')).toBeEmpty();
  await expect(page.locator(copy)).toBeDisabled();
});

test('homepage downloads only the player art needed at each layout size', async ({ page }) => {
  const market = '/assets/images/rsps-market.webp';
  const party = '/assets/images/rsps-party.webp';
  const players = ['oathplate', 'virtus'].map(name => '/assets/images/' + name + '.webp');
  for (const path of ['/', '/es/']) {
    for (const width of [390, 980, 981, 1279, 1280, 1920]) {
      await page.setViewportSize({width, height: 900});
      await page.goto(path);
      const backdrop = page.locator('#buy-gold .hero__backdrop');
      await expect(backdrop).toHaveAttribute('aria-hidden', 'true');
      const layers = await page.evaluate(() => ['body', 'overlay'].map((_, index) =>
        getComputedStyle(document.body, index ? '::before' : null).backgroundImage.includes('rsps-adventure-background.webp')));
      expect(layers).toEqual([width < 981, width >= 981]);
      const scene = width >= 981 ? market : '/assets/rsps-adventure-background.webp';
      await expect(backdrop).toHaveCSS('background-image', new RegExp(scene));
      const preloads = await page.locator('link[rel="preload"][as="image"]').evaluateAll(links =>
        links.filter(link => matchMedia(link.media).matches).map(link => new URL(link.href).pathname));
      expect(preloads).toEqual([scene]);
      const target = width >= 1280 ? backdrop : page.locator(width >= 981 ? '.hero-reputation' : '#buy-gold h1');
      const painted = await target.evaluate(el => getComputedStyle(el, '::after').backgroundImage);
      const expected = width >= 1280 ? players : [party];
      for (const file of expected) expect(painted).toContain(file);
      const loaded = await page.evaluate(() => performance.getEntriesByType('resource')
        .map(r => new URL(r.name).pathname)
        .filter(p => p.startsWith('/assets/images/')).sort());
      expect(loaded).toEqual([...expected, ...(width >= 981 ? [market] : [])].sort());
      await expect(page.locator('link[rel="preload"][as="image"][href="' + market + '"]'))
        .toHaveAttribute('media', '(min-width: 981px)');
    }
  }
});

test('mobile homepage tab order follows the server cards before reviews', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    for (const width of [320, 980]) {
      await page.setViewportSize({ width, height: 844 });
      await page.locator('.hero-sell').press('Tab');
      await expect(page.locator('[data-server-picker]').first()).toBeFocused();
      await page.locator('.picker-help').press('Tab');
      await expect(page.locator('.hero-reputation__badge').first()).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator('.picker-help')).toBeFocused();
    }
  }
});

test('mobile chooser, server directory and navigation agree in both languages', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    const cards = page.locator('[data-server-picker]');
    await expect(cards).toHaveCount(SERVER_ORDER.length);
    await expect(page.locator('article.rate-row')).toHaveCount(SERVER_ORDER.length);
    const choose = page.locator('.hero__secondary-action:visible');
    await expect(choose).toBeInViewport({ratio:1});
    await expect(choose).toHaveAttribute('href','#gold-rates');
    await expect(cards.first()).toBeInViewport({ratio:1});
    await choose.click();
    await expect(page.locator('#gold-rates')).toBeFocused();
    await expect(cards.first()).toBeInViewport({ratio:1});
    await page.goto(path);
    const targets = loc => loc.evaluateAll(links => links.map(link => link.pathname));
    expect(await targets(cards)).toEqual(await targets(page.locator('article.rate-row > a')));
    const per = path === '/es/' ? 'por' : 'per';
    const spawnRate = `$7 ${per} 1T (100T+)`;
    for (const [id, rate] of [['impact', `$1 ${per} 1B (100B+)`], ['roatPkz', `$3 ${per} 1M (50M+)`], ['spawnPk', spawnRate]]) {
      await expect(page.locator(`[data-server-picker="${id}"]`)).toContainText(rate);
      await expect(page.locator(`[data-directory-server="${id}"]`)).toContainText(rate);
    }
    for (const card of [page.locator('[data-server-picker="spawnPk"]'),page.locator('.rate-row a[href$="/spawnpk-gold.html"]')]) {
      const description = await card.locator('p').allTextContents();
      const title = path === '/es/' && description.length ? 'Oro de SpawnPK en T y Cash Bags' : 'SpawnPK';
      await expect(card).toHaveAccessibleName([title, ...description, spawnRate].join(' '));
    }
    const otherLogo = path === '/es/' ? 'other-es.svg' : 'other.svg';
    const otherName = path === '/es/' ? 'Otros RSPS en inglés Consultar precio' : 'Other RSPS Ask for a quote';
    for (const link of [page.locator('[data-server-picker="other"]'), page.locator('.rate-row a[href$="/other-rsps-gold.html"]')]) {
      const description = await link.locator('p').allTextContents();
      const quote = path === '/es/' ? 'Consultar precio' : 'Ask for a quote';
      await expect(link).toHaveAccessibleName(otherName.replace(quote, [...description, quote].join(' ')));
      const icon = link.locator('img');
      await expect(icon).toHaveAttribute('src', '/assets/server-picker/' + otherLogo);
      await expect(icon).toHaveAttribute('alt', '');
      await expect.poll(() => icon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    await expect(page.locator('[data-server-picker="alora"]')).toHaveAttribute('href','/alora-gold.html');
    if (path === '/es/') await expect(page.locator('[data-server-picker="alora"]')).toContainText('en inglés');
    for (const hash of ['#servers','#gold-rates']) {
      await page.locator('.site-menu-toggle').click();
      await page.locator('.site-header .nav a[href="' + hash + '"]').click();
      await expect(page.locator(hash)).toBeFocused();
      await expect.poll(() => page.locator(hash).evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(25);
      await expect(page.locator(hash)).toBeInViewport();
    }
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /wide_bright|hero-bg|rsps-market|masori\.webp|oathplate\.webp|virtus\.webp/.test(r.name)))).toBe(false);
  }
});

test('homepage prices disclose fees before the first row and keep both mobile shortcuts usable',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const locale of ['en','es']) {
    const es = locale==='es';
    await page.goto(es?'/es/':'/');
    const art = page.locator('.server-picker__heading img');
    await expect(art).toHaveAttribute('alt','');
    await art.evaluate(img => img.decode());
    expect(await art.evaluate(img => ({
      local: new URL(img.currentSrc).origin === location.origin,
      decorative: !img.closest('a, button') && img.tabIndex < 0,
      reserved: img.naturalWidth === Number(img.getAttribute('width')) &&
        img.naturalHeight === Number(img.getAttribute('height')),
    }))).toEqual({local:true, decorative:true, reserved:true});
    const menu = page.locator('nav.server-picker__grid');
    await expect(menu).toHaveAccessibleDescription(es?'USD antes de comisiones':'USD before fees');
    const prices = page.locator('.hero__secondary-action:visible');
    const sell = page.locator('.hero-sell');
    for (const width of [320,390,700,981,1440]) {
      await page.setViewportSize({width,height:width<700?740:810});
      const mobile = width<=700;
      const name = mobile ? (es?'Ver precios':'Server prices') : (es?'Ver servidores compatibles':'View Supported Servers');
      await expect(prices).toHaveAccessibleName(name);
      const [first,illustration,heading,fee,buyArea,sellArea] = await Promise.all([
        menu.locator('a').first(),art,page.locator('#order-card-title'),page.locator('#picker-fees'),prices,sell
      ].map(node=>node.boundingBox()));
      expect(illustration.x).toBeGreaterThan(Math.max(heading.x+heading.width,fee.x+fee.width));
      expect(first.y).toBeGreaterThan(Math.max(illustration.y+illustration.height,fee.y+fee.height));
      if (mobile) {
        expect(sellArea.y).toBeCloseTo(buyArea.y,0);
        expect(sellArea.x).toBeGreaterThan(buyArea.x+buyArea.width);
        expect(Math.min(sellArea.height,buyArea.height)).toBeGreaterThanOrEqual(44);
      }
      if (width===390) await expect(menu.locator('[data-server-picker="spawnPk"]')).toBeInViewport({ratio:1});
    }
  }
});

test('homepage shortcuts preserve browser history, visible focus and one consistent event', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.shortcutEvents = [];
    window.addEventListener('rspshub:interaction', event => window.shortcutEvents.push(event.detail));
  });
  for (const path of ['/', '/es/']) {
    for (const width of [390, 981]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const events = [];
      for (const [selector, hash, action, label] of [
        width <= 700
          ? ['.hero__secondary-action:visible', '#gold-rates', 'view-prices', 'gold-rates']
          : ['.hero__secondary-action:visible', '#servers', 'view-servers', 'servers'],
        ['.hero-sell', '#sell', 'view-sell', 'sell-gold'],
      ]) {
        const shortcut = page.locator(selector);
        await shortcut.focus();
        const start = await page.evaluate(() => scrollY);
        await page.keyboard.press('Enter');
        await expect(page.locator(hash)).toBeFocused();
        await expect(page.locator(hash + ' h2')).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => location.hash)).toBe(hash);
        events.push({ action, page: path, label });
        expect(await page.evaluate(() => window.shortcutEvents)).toEqual(events);
        if (hash === '#sell' && width > 980) {
          await page.keyboard.press('Shift+Tab');
          const previous = page.locator('.section-resource-link a');
          await expect(previous).toBeFocused();
          const header = await page.locator('.site-header').boundingBox();
          await expect.poll(async () => (await previous.boundingBox()).y).toBeGreaterThanOrEqual(header.y + header.height);
        }
        await page.goBack();
        await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
        await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(start, 0);
      }
    }
  }
});

test('homepage back and forward restore keyboard position without stealing focus from controls', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    const prices = page.locator('.hero__secondary-action:visible');
    await prices.press('Enter');
    await expect(page.locator('#gold-rates')).toBeFocused();
    await page.goBack();
    await expect(prices).toBeFocused();
    await page.goForward();
    await expect(page.locator('#gold-rates')).toBeFocused();
    await page.locator('.picker-help').press('Enter');
    await expect(page.locator('#how-it-works')).toBeFocused();
    await page.goBack();
    await expect(page.locator('#gold-rates')).toBeFocused();
    await page.goForward();
    await expect(page.locator('#how-it-works')).toBeFocused();
    for (const selector of ['.buying-steps a[href="#servers"]', '.buying-steps a[href="#minimum-orders"]', '.step-actions a.btn--discord']) {
      await page.keyboard.press('Tab');
      await expect(page.locator(selector)).toBeFocused();
    }
    await page.goBack();
    await expect(page.locator('.step-actions a.btn--discord')).toBeFocused();
  }
});

test('legacy SpawnPK navigation focuses the real section, including on repeated activation', async ({page}) => {
  await page.setViewportSize({width:1440,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/spawnpk-gold.html');
  const link = page.locator('.site-header a[href="#rates"]');
  for (let i = 0; i < 2; i++) {
    await link.press('Enter');
    await expect(page.locator('#spk-rates')).toBeFocused();
    await expect(page.locator('#rates')).not.toHaveAttribute('tabindex');
  }
});

test('homepage direct links keep their headings clear of the menu without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, reducedMotion: 'reduce', viewport: { width: 1440, height: 800 } });
  try {
    for (const path of ['/', '/es/']) {
      for (const hash of ['#servers', '#gold-rates', '#sell', '#why-trust-us']) {
        await page.goto(path + hash);
        const heading = page.locator(hash + ' h2');
        await expect(heading).toBeInViewport({ ratio: 1 });
        const header = await page.locator('.site-header').boundingBox();
        expect((await heading.boundingBox()).y).toBeGreaterThanOrEqual(Math.max(0, header.y + header.height));
      }
    }
  } finally {
    await page.close();
  }
});

test('homepage server names, prices and artwork fit the cards at each layout size', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/es/']) {
    await page.goto(path + '#servers');
    const cards = page.locator('#servers [data-directory-server]');
    await expect(cards).toHaveCount(SERVER_ORDER.length);
    await page.locator('#servers').evaluate(async el => {
      await document.fonts.ready;
      await Promise.all(Array.from(el.querySelectorAll('img'), img => img.decode()));
    });
    for (const width of [320, 390, 490, 620, 749, 750, 920, 1051, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      const failures = await cards.evaluateAll(links => links.filter(link => {
        const box = link.getBoundingClientRect();
        const parts = Array.from(link.querySelectorAll('.rate-art, h3, p, .rate-amount, .rate-quote, .rate-arrow'),
          node => node.getBoundingClientRect());
        return box.left < 0 || box.right > innerWidth || box.height < 44 || parts.some((a, i) =>
          !a.width || !a.height || a.left < box.left || a.right > box.right ||
          a.top < box.top || a.bottom > box.bottom || parts.slice(i + 1).some(b =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
      }).map(link => link.dataset.directoryServer));
      expect(failures, path + ' at ' + width + 'px').toEqual([]);
    }
  }
});

test('homepage directory works without JavaScript and describes each server in both languages', async ({ browser, baseURL }) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled:false, locale:'en-US', reducedMotion:'reduce'});
  try {
    for (const path of ['/', '/es/']) {
      await page.goto(path + '#servers');
      const directory = page.locator('#servers');
      await expect(directory.locator('h2')).toBeInViewport({ratio: 1});
      await expect(directory.locator('.directory-heading')).toContainText(path === '/' ? 'USD before fees' : 'USD antes de comisiones');
      await expect(directory.locator('[data-action="discord-servers"]')).toHaveAttribute('href',DISCORD.profileUrl);
      const links = directory.locator('[data-directory-server]');
      await expect(links).toHaveCount(SERVER_ORDER.length);
      for (const id of SERVER_ORDER) {
        const card = directory.locator('[data-directory-server="' + id + '"]');
        await expect(card).toHaveAccessibleName((await card.innerText()).replace(/\s+/g, ' ').trim());
        const picker = page.locator('[data-server-picker="' + id + '"]');
        await expect(card).toHaveAttribute('href',await picker.getAttribute('href'));
        await expect(card.locator('.rate-amount, .rate-quote')).toHaveText(await picker.locator('.choice-price, .choice-quote').innerText());
      }
      await directory.locator('[data-directory-server="roatPkz"]').press('Enter');
      await expect(page).toHaveURL(path+'roat-pkz-gold.html');
    }
  } finally { await page.close(); }
});

test('homepage reviews and source links work without JavaScript in both languages', async ({browser, baseURL}) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled: false, locale: 'en-US'});
  try {
    for (const path of ['/', '/es/']) {
      await page.goto(path + '#why-trust-us');
      const reviews = page.locator('#why-trust-us');
      await expect(reviews).not.toContainText(/\b20\d{2}\b|a6d9/i);
      await expect(page.locator('.hero-reputation')).not.toContainText(/a6d9/i);
      for (const [source, {profileUrl}] of Object.entries(REPUTATION)) {
        const selector = '[data-reputation-link="' + source + '"]';
        await expect(reviews.locator(selector)).toHaveAttribute('href', profileUrl);
        await expect(page.locator('.hero-reputation ' + selector)).toHaveAttribute('href', profileUrl);
      }
      const marketplace = reviews.locator('.reputation-eldorado-quotes figure');
      await expect(marketplace).toHaveCount(3);
      for (const figure of await marketplace.all()) {
        const quote = figure.locator('blockquote');
        await expect(quote).toHaveAttribute('lang', 'en');
        await expect(quote).toHaveAttribute('cite', REPUTATION.eldorado.profileUrl);
        await expect(figure.locator('figcaption')).toContainText(/\*{3}/);
      }
      const excerpts = reviews.locator('.reputation-sythe-quotes figure');
      await expect(excerpts).toHaveCount(3);
      for (const figure of await excerpts.all()) {
        const quote = figure.locator('blockquote');
        const cite = await quote.getAttribute('cite');
        expect(cite).toMatch(/^https:\/\/www\.sythe\.org\/threads\/a6d9-vouches\/post-\d+$/);
        await expect(quote).toHaveAttribute('lang', 'en');
        await expect(figure.locator('figcaption a')).toHaveAttribute('href', cite);
      }
      await expect(reviews.locator('[data-action="discord-reviews"]')).toHaveAttribute('href', DISCORD.profileUrl);
    }
  } finally {
    await page.close();
  }
});

test('homepage FAQ minimums fit small screens and the buying template opens at the copy button', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:660});
  for (const path of ['/', '/es/']) {
    await page.goto(path + '#faq');
    const faq = page.locator('#faq');
    const minimums = faq.locator('details:has(.minimum-orders)');
    await minimums.locator('summary').click();
    await expect(minimums.locator('tbody tr')).toHaveCount(3);
    await expect(minimums.locator('table')).toBeInViewport({ratio:1});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const buy = faq.locator('a[href="#buying-message"]');
    await faq.locator('details').filter({has:page.locator('a[href="#buying-message"]')}).locator('summary').click();
    await buy.press('Enter');
    await expect(page.locator('#buying-message')).toBeFocused();
    await expect(page.locator('#discord-example-message')).toBeInViewport({ratio:1});
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-profile-copy="message"]')).toBeFocused();
  }
});

test('buyers and sellers can find the correct rates and localized terms from the homepage', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const path of ['/','/es/']) {
    const es = path === '/es/';
    await page.goto(path);
    await expect(page.locator('.hero-label')).toHaveText(es
      ? ['Entrega rápida de oro RSPS','Encuentra tu servidor']
      : ['Fast RSPS gold delivery','Find your server']);
    const sell = page.locator('#sell');
    await page.locator('.hero-sell').click();
    await expect(sell).toBeFocused();
    await expect(sell.locator('h2')).toBeInViewport({ratio:1});
    await expect(sell.locator('[data-action="discord-sell"]')).toHaveAttribute('href',DISCORD.profileUrl);
    const links = await sell.locator('p a').evaluateAll(list=>list.map(link=>link.getAttribute('href')));
    expect(links).toEqual(['impact-gold.html#sell','roat-pkz-gold.html#sell','spawnpk-gold.html#spk-sell'].map(dest=>path+dest));
    for (const href of links) {
      await page.goto(href);
      await expect(page.locator(href.slice(href.indexOf('#'))+' h2')).toBeInViewport({ratio:1});
    }
    await expect(page.locator('.gold-minimum')).toContainText(SERVERS.spawnPk.minimumUnits+'T');
  }
});

test('homepage language choices work when browser storage is blocked', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const blocked = () => { throw new DOMException('Storage denied', 'SecurityError'); };
    if (location.pathname === '/') {
      for (const name of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, name, {get:blocked});
      }
    } else {
      Storage.prototype.getItem = Storage.prototype.setItem = blocked;
    }
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const [from, to] of [['en','es'], ['es','en']]) {
    const trigger = page.locator('.language-trigger');
    await trigger.press('Enter');
    await expect(page.locator('.language-option[data-language-code="' + from + '"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.language-option[data-language-code="' + to + '"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', to);
  }
  expect(errors).toEqual([]);
});

test('Spanish hint does not cover the header or quote controls on small screens', async ({browser, baseURL}) => {
  const page = await browser.newPage({locale:'es-ES', viewport:{width:320,height:670}, baseURL});
  try {
    // Exercise the pre-paint branch even on a slow test worker.
    await page.addInitScript(() => {
      const entries = performance.getEntriesByType.bind(performance);
      performance.getEntriesByType = type => type === 'paint' ? [] : entries(type);
    });
    await page.goto('/impact-gold.html');
    const suggestion = page.locator('#languageSuggestion');
    await expect(suggestion).toBeVisible();
    const [header, hint, field] = await Promise.all(['.site-header','#languageSuggestion',amount].map(s=>page.locator(s).boundingBox()));
    expect(hint.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(hint.y + hint.height).toBeLessThan(field.y);
    expect(hint.x + hint.width).toBeLessThanOrEqual(320);
    await page.fill(amount,'10');
    await suggestion.locator('a').click();
    await expect(page.locator('html')).toHaveAttribute('lang','es');
    await expect(page.locator(amount)).toHaveValue('10');
  } finally { await page.close(); }
});

test('a delayed Spanish hint leaves painted storefronts in place', async ({browser, baseURL}) => {
  const page = await browser.newPage({locale:'es-ES', viewport:{width:390,height:844}, baseURL, reducedMotion:'reduce'});
  try {
    for (const path of ['/', '/roat-pkz-gold.html', '/spawnpk-gold.html', '/impact-gold.html']) {
      const gate = Promise.withResolvers();
      await page.route('**/assets/build/js/*.js', async route => {
        await gate.promise;
        await route.continue();
      }, {times:1});
      await page.goto(path, {waitUntil:'commit'});
      await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
      const main = page.locator('main');
      const before = await main.boundingBox();
      gate.resolve();
      await page.waitForLoadState('load');
      await expect(page.locator('#languageSuggestion')).toHaveCount(0);
      expect((await main.boundingBox()).y).toBeCloseTo(before.y, 0);
      const trigger = page.locator('.language-trigger');
      await expect(trigger).toHaveAccessibleDescription(/disponible en español/);
      expect(await trigger.evaluate(el => getComputedStyle(el, '::after').content)).toBe('"ES"');
    }
    await page.fill(amount, '10');
    await page.locator('.language-trigger').click();
    await page.locator('.language-option[lang="es"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator(amount)).toHaveValue('10');
    await page.goto('/impact-gold.html');
    await expect(page.locator('#languageSuggestion, .suggest-spanish')).toHaveCount(0);
  } finally { await page.close(); }
});

test('a visitor without JavaScript has a usable manual request path', async ({browser, baseURL}) => {
  const page = await browser.newPage({javaScriptEnabled:false, baseURL, viewport:{width:390,height:844}});
  try {
    for (const url of ['/impact-gold.html', '/es/roat-pkz-gold.html', '/other-rsps-gold.html']) {
      await page.goto(url);
      await expect(page.locator('[data-quote-fallback]')).toBeVisible();
      await expect(page.locator('[data-quote-fallback]')).toContainText(DISCORD.username);
      await expect(page.locator('[data-server-quote] a')).toBeVisible();
      await expect(page.locator(copy)).toBeHidden();
    }
  } finally { await page.close(); }
});

test('storefronts keep Eldorado reviews without displaying or checking listings', async ({page, request}) => {
  const requests = [];
  const scripts = [];
  page.on('request', req => {
    const url = new URL(req.url());
    if (/(^|\.)eldorado\.gg$/i.test(url.hostname) || /\/marketplace(?:\.js|-status\.json)$/i.test(url.pathname)) {
      requests.push(req.url());
    }
  });
  page.on('response', response => {
    if (response.request().resourceType() === 'script') scripts.push(response);
  });
  await page.clock.install();
  for (const locale of ['', 'es/']) {
    for (const server of ['impact', 'roat-pkz', 'spawnpk']) {
      const url = '/' + locale + server + '-gold.html';
      scripts.length = 0;
      await page.goto(url);
      const reviews = page.locator('[data-reputation-link="eldorado"]');
      await expect(reviews).toBeVisible();
      await expect(reviews).toHaveAttribute('href', REPUTATION.eldorado.profileUrl);
      await expect(page.locator('.marketplace, [data-marketplace-server], [data-marketplace-status], [data-marketplace-link], [data-action="eldorado-offer"]')).toHaveCount(0);
      expect(await page.content(), url).not.toMatch(/eldorado\.gg\/osrs-items\/oi\/|private=true/i);
      // The build folds page scripts into a shared, hashed filename.
      expect(scripts.length, url).toBeGreaterThan(0);
      for (const script of scripts) {
        expect(await script.text(), url).not.toMatch(/data-marketplace-|marketplace-status\.json|eldorado-offer/);
      }
      await page.clock.fastForward(31 * 60000);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(requests, url).toEqual([]);
    }
  }
  expect((await request.get('/assets/marketplace-status.json')).status()).toBe(404);
});

for (const javaScriptEnabled of [true, false]) {
  test.describe('Minimum order navigation with JavaScript ' + (javaScriptEnabled ? 'on' : 'off'), () => {
    test.use({ javaScriptEnabled, reducedMotion: 'reduce' });

    test('comparison links reveal all minimums and direct links to the correct price lists', async ({page}) => {
      for (const path of ['/', '/es/']) {
        await page.goto(path);
        await page.locator('#how-it-works a[href="#minimum-orders"]').press('Enter');
        const table = page.locator('#minimum-orders');
        await expect(table).toBeInViewport({ratio: 1});
        await expect(table.locator('tbody tr')).toHaveCount(3);
        await expect(table.locator('a').last()).toHaveAttribute('href', path + 'spawnpk-gold.html#spk-price-list');
        await expect(page.locator('#sell .seller-routes img')).toHaveCount(3);
      }
    });
  });
}

for (const javaScriptEnabled of [true, false]) {
  test.describe('Native shop FAQ with JavaScript ' + (javaScriptEnabled ? 'on' : 'off'), () => {
    test.use({ javaScriptEnabled });
    test('the latest question stays open even before the first toggle event fires', async ({page}) => {
      for (const entry of pages.filter(p => p.family === 'home' || p.family.startsWith('commercial-'))) {
        await page.goto(entry.pathname);
        const questions = page.locator('.faq-list details');
        const active = await questions.evaluateAll(items => {
          const last = items.length - 1;
          // Choose two questions in the same task, including across FAQ columns.
          items[0].querySelector('summary').click();
          items[last].querySelector('summary').click();
          return items.filter(item => item.open).map(item => item === items[last]);
        });
        expect(active, entry.pathname).toEqual([true]);
        await questions.nth(1).locator('summary').press('Space');
        await expect(questions.nth(1)).toHaveJSProperty('open', true);
        await expect(page.locator('.faq-list details[open]')).toHaveCount(1);
      }
    });
  });
}
