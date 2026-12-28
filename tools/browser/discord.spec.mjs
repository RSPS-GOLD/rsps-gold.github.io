import { test, expect } from '@playwright/test';
import { pages } from '../../src/data/pages.mjs';
import { DISCORD } from '../../src/data/site.mjs';

const sales = pages.filter(p => p.family === 'home' || p.family.startsWith('commercial-'));

test('every storefront offers the correct Discord profile and a working username copy on mobile', async ({page,context}) => {
  test.setTimeout(150000);
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.setViewportSize({width:320,height:660});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(() => {
    window.contactActions = [];
    window.addEventListener('rspshub:interaction', e=>window.contactActions.push(e.detail.action));
    // Inspect clicks without opening the user's real Discord profile.
    document.addEventListener('click',e=>{
      if(e.target.closest('a[href^="https://discord.com/users/"]'))e.preventDefault();
    },true);
  });
  for (const p of sales) {
    await page.goto(p.pathname);
    const copy = page.locator('.copy-handle');
    const header = page.locator('a[data-action="discord-header"]');
    const hero = page.locator('a[data-action="discord-hero"]');
    for (const link of [header,hero]) {
      await expect(link).toBeInViewport({ratio:1});
      await expect(link).toHaveAttribute('href',DISCORD.profileUrl);
      await expect(link).toHaveAttribute('rel',/noopener/);
      await expect(link).toHaveAttribute('target','_blank');
      const rect = await link.boundingBox();
      expect(rect.height,p.output).toBeGreaterThanOrEqual(44);
      await link.click();
    }
    await expect(copy).toBeInViewport({ratio:1});
    await expect(copy).toContainText(DISCORD.username);
    await page.evaluate(()=>navigator.clipboard.writeText('test'));
    await copy.click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(DISCORD.username);
    await expect.poll(()=>page.evaluate(()=>window.contactActions)).toEqual([
      'discord-header','discord-hero','copy-discord','copy-discord-success'
    ]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth),p.output).toBe(320);
    if (p.translationKey) {
      await page.locator('.language-trigger').click();
      await expect(page.locator('#languageMenu')).toBeInViewport({ratio:1});
      await page.keyboard.press('Escape');
    }
    await page.locator('.site-menu-toggle').click();
    await expect(page.locator('.site-header .nav')).toBeVisible();
  }
});

test('homepage copy failure leaves a selectable Discord username until a successful retry', async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  await page.addInitScript(() => {
    // Deny both clipboard paths, then allow a retry without touching the system clipboard.
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => {
        if (!window.allowWrite) throw new Error('Clipboard blocked');
        window.copiedText = text;
      }
    } });
    document.execCommand = () => false;
  });
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    const copy = page.locator('.announcement .copy-handle');
    const help = page.locator('#copy-help');
    const label = (path === '/' ? 'Copy ' : 'Copiar ') + DISCORD.username;
    await expect(copy).toHaveAccessibleName(label + (path === '/' ? ' for Discord' : ' para Discord'));
    expect((await copy.boundingBox()).y).toBeCloseTo((await page.locator('.language-trigger').boundingBox()).y, 0);
    await copy.click();
    await expect(help).toBeVisible();
    await expect(help.locator('strong')).toHaveText(DISCORD.username);
    await expect(copy).toHaveAccessibleDescription(await help.innerText());
    await expect(copy).toBeFocused();
    await expect(page.locator('#copy-toast')).not.toHaveClass(/is-visible/);
    await page.evaluate(() => { window.allowWrite = true; });
    await copy.click();
    await expect(help).toBeHidden();
    await expect(copy).not.toHaveAttribute('aria-describedby');
    expect(await page.evaluate(() => window.copiedText)).toBe(DISCORD.username);
  }
});

test('a fresh mobile visit does not download desktop Discord artwork', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    expect(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => entry.name.includes('discord-contact-button')))).toEqual([]);
  }
});

test('homepages retain the published Discord artwork, labels and mobile button', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  for (const [path, label] of [['/', 'Add a6d9 on Discord'], ['/es/', 'Añadir a a6d9 en Discord']]) {
    await page.setViewportSize({width:1440,height:900});
    await page.goto(path);
    const contact = page.locator('.site-header [data-action="discord-header"]');
    const art = contact.locator('img');
    await expect(contact).toHaveAccessibleName(label.replace('a6d9', DISCORD.username));
    await expect(contact).toHaveCSS('width','240px');
    await expect(art).toBeVisible();
    await expect(art).toHaveAttribute('src', /discord-contact-button-v2\.webp$/);
    expect(await art.evaluate(img=>img.complete && img.naturalWidth > 0)).toBeTruthy();
    const motion = () => contact.evaluate(el=>getComputedStyle(el,'::after').animationName);
    expect(await motion()).toBe('discord-cta-sheen');
    expect(await contact.evaluate(el => getComputedStyle(el,'::after').animationIterationCount)).toBe('1');
    await page.emulateMedia({reducedMotion:'reduce'});
    expect(await motion()).toBe('none');
    await expect(page.locator('[data-action="discord-hero"]')).toHaveText(label.replace('a6d9', DISCORD.username));
    await expect(page.locator('.announcement [data-copy="discord"]')).toBeVisible();
    await page.setViewportSize({width:390,height:844});
    const labelNode = contact.locator('.discord-image-cta__label');
    await expect(labelNode).toHaveCSS('transition-property','none');
    await expect(contact).toHaveCSS('width','74px');
    await expect(contact).toHaveCSS('height','44px');
    await expect(art).toBeHidden();
    await expect.poll(() => art.evaluate(img => new URL(img.currentSrc).pathname)).toBe('/assets/discord-mark.svg');
    await page.emulateMedia({reducedMotion:'no-preference'});
  }
});

test('profile links and copy feedback stay usable after repeated clicks',async({page,context})=>{
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.setViewportSize({width:360,height:640});
  for (const lang of ['/','/es/']) {
    await page.goto(lang+'#how-it-works');
    await expect(page.locator('.step-actions a.btn--discord')).toHaveAttribute('href',DISCORD.profileUrl);
    await page.locator('.step-actions [href="#discord-id"]').click();
    await expect(page.locator('#discord-id')).toBeFocused();
    await expect(page.locator('#contact-uid')).toBeInViewport();
    await expect(page.locator('#contact-username')).toBeInViewport();
    const button=page.locator('[data-profile-copy="uid"]');
    const initial=await button.innerText();
    await button.dblclick();
    await expect(button).toHaveClass(/is-copied/);
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(DISCORD.userId);
    await expect(button).toHaveText(initial, {useInnerText:true});
  }
});

test('keyboard users copy the displayed buying and selling messages in both languages', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(() => {
    // Keep these messages out of the system clipboard and isolate parallel tests.
    window.messageCopies = [];
    Object.defineProperty(navigator, 'clipboard', {value: {
      writeText: async text => { window.messageCopies.push(text); }
    }});
  });
  for (const path of ['/', '/es/']) {
    await page.goto(path);
    await page.locator('.site-menu-toggle').click();
    await page.locator('.site-header .nav [href="#contact"]').click();
    await expect(page.locator('#contact')).toBeFocused();
    const buying = page.locator('#discord-example-message');
    const selling = page.locator('#discord-sell-message');
    await expect(buying).toBeVisible();
    await expect(selling).toBeVisible();
    const buyText = await buying.innerText();
    const sellText = await selling.innerText();
    expect(buyText).toMatch(path === '/' ? /\bbuy\b/i : /\bcomprar\b/i);
    expect(sellText).not.toMatch(/\[(price|precio)\]/);
    expect(sellText).toContain(path === '/' ? 'receive after fees?' : 'recibiría después de las comisiones?');
    await page.locator('[data-profile-copy="message"]').press('Enter');
    const copies = () => page.evaluate(() => window.messageCopies);
    await expect.poll(copies).toEqual([buyText]);

    await page.locator('.hero-sell').press('Enter');
    await expect(page.locator('#sell')).toBeFocused();
    await page.locator('#sell a[href="#selling-message"]').press('Enter');
    await expect(page.locator('#selling-message')).toBeFocused();
    await expect(selling).toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-profile-copy="sell-message"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(copies).toEqual([buyText, sellText]);
  }
});

test('both Discord message templates remain readable without JavaScript', async ({browser,baseURL}) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled:false, viewport:{width:360,height:780}});
  try {
    for (const path of ['/', '/es/']) {
      await page.goto(path + '#contact');
      await expect(page.locator('#discord-example-message')).toBeVisible();
      await page.locator('#sell a[href="#selling-message"]').click();
      await expect(page.locator('#discord-sell-message')).toBeInViewport();
      await expect(page.locator('#contact [data-profile-copy]:visible')).toHaveCount(0);
    }
  } finally { await page.close(); }
});

test('Impact clears old copy prompts on changes without replacing the clipboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.requests = [];
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.requests.push(text); },
    } });
  });
  for (const path of ['/impact-gold.html', '/es/impact-gold.html']) {
    await page.goto(path + '?amount=45');
    const toast = page.locator('#copy-toast');
    const actions = page.locator('.gold-quote-actions');
    const copy = actions.locator('button');
    const original = await copy.textContent();
    const request = await page.locator('[data-quote-message]').textContent();
    await copy.click();
    await expect(toast).toHaveClass(/is-visible/);
    await page.locator('[data-better-tier]').click();
    await expect(page.locator('[data-quote-amount]')).toHaveValue('50');
    await expect(copy).toHaveText(original);
    await expect(actions).not.toHaveClass(/request-copied/);
    await expect(toast).not.toHaveClass(/is-visible/);
    expect(await page.evaluate(() => window.requests)).toEqual([request]);

    await copy.click();
    await expect(actions).toHaveClass(/request-copied/);
    await page.locator('#sell-amount').fill('27');
    await expect(actions).not.toHaveClass(/request-copied/);
    await expect(toast).not.toHaveClass(/is-visible/);
    await page.locator('.seller-quote .copy-btn').click();
    await expect(page.locator('.seller-quote')).toHaveClass(/request-copied/);
    await page.locator('[data-quote-amount]').fill('75');
    await expect(page.locator('.seller-quote')).not.toHaveClass(/request-copied/);
    await expect(toast).not.toHaveClass(/is-visible/);
  }
});

test('a late clipboard result never restores feedback after switching trades', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise(resolve => { window.finishCopy = resolve; }),
    } });
  });
  await page.goto('/impact-gold.html?amount=45');
  await page.locator('.gold-quote-actions button').click();
  await page.locator('#sell-amount').fill('20');
  await page.evaluate(() => window.finishCopy());
  await expect(page.locator('#copy-toast')).not.toHaveClass(/is-visible/);
  await expect(page.locator('.request-copied')).toHaveCount(0);
});

test('mobile feedback leaves Discord and manually selected requests visible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async () => { if (window.blockCopy) throw new Error('Blocked'); },
    } });
    document.execCommand = () => false;
  });
  await page.goto('/es/impact-gold.html?amount=45');
  const toast = page.locator('#copy-toast');
  const copy = page.locator('.gold-quote-actions .copy-btn');
  const discord = page.locator('[data-quote-contact]');
  await discord.evaluate(link => link.scrollIntoView({ block: 'end' }));
  await copy.click();
  await expect(toast).toHaveClass(/is-visible/);
  const rect = await toast.boundingBox();
  expect(rect.y + rect.height).toBeLessThan((await discord.boundingBox()).y);

  await page.evaluate(() => { window.blockCopy = true; });
  const contact = page.locator('[data-contact-quote]');
  await contact.locator('button').evaluate(button => button.scrollIntoView({ block: 'end' }));
  await contact.locator('button').click();
  await expect(contact.locator('[data-final-message]')).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => getSelection().toString().trim()))
    .toBe(await page.locator('[data-quote-message]').textContent());
});

test('sales contact links work independently of clipboard access and JavaScript',async({browser,baseURL})=>{
  const p=await browser.newPage({baseURL,viewport:{width:360,height:780},javaScriptEnabled:false});
  try {
    for(const path of ['/','/impact-gold.html','/es/spawnpk-gold.html']) {
      await p.goto(path);
      await expect(p.locator('.copy-handle')).toBeHidden();
      await expect(p.locator('[data-action="discord-hero"]')).toBeVisible();
      await expect(p.locator('[data-action="discord-hero"]')).toHaveAttribute('href',DISCORD.profileUrl);
      await expect(p.locator('.language-noscript a').first()).toBeVisible();
    }
  } finally { await p.close(); }
});
