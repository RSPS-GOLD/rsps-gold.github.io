import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import axe from 'axe-core';
import { pages } from '../../src/data/pages.mjs';
import { minifyCss } from '../lib/bundles.mjs';

test('CSS minification preserves every parsed selector in the authoring corpus', async ({page}) => {
  const files = (await fs.readdir('.')).filter(file => file.endsWith('.css'));
  for (const file of files) {
    const source = await fs.readFile(file,'utf8');
    const result = await page.evaluate(({source, compact}) => {
      function selectors(css) {
        const sheet = new CSSStyleSheet(); sheet.replaceSync(css);
        function walk(rules) { return Array.from(rules).flatMap(rule => rule.selectorText ? [rule.selectorText] : rule.cssRules ? walk(rule.cssRules) : []); }
        return walk(sheet.cssRules);
      }
      return {before:selectors(source),after:selectors(compact)};
    }, {source,compact:minifyCss(source)});
    expect(result.after, file).toEqual(result.before);
  }
});

test('all generated pages load without broken resources, console errors or overflow', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if(message.type() === 'error' && !(message.location().url.endsWith('/404.html') && message.text().includes('404'))) errors.push(message.text()); });
  page.on('response', response => { if(response.status() >= 400 && !response.url().endsWith('/404.html')) errors.push(`${response.status()} ${response.url()}`); });
  for (const entry of pages) {
    const response = await page.goto(entry.pathname);
    expect(response.status(),entry.output).toBe(entry.family === 'error' ? 404 : 200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),entry.output).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('static headers stay in place while delayed scripts load, with working menus', async ({page}) => {
  await page.addInitScript(() => {
    window.headerShifts = [];
    new PerformanceObserver(list => list.getEntries().forEach(entry => {
      if (!entry.hadRecentInput && entry.sources?.some(source => source.node?.closest?.('.site-header'))) window.headerShifts.push(entry.value);
    })).observe({type:'layout-shift',buffered:true});
  });
  await page.route('**/assets/build/js/*.js', async route => { await new Promise(resolve => setTimeout(resolve,350)); await route.continue(); });
  for (const url of ['/', '/es/', '/spawnpk-gold.html', '/es/spawnpk-gold.html', '/impact-gold.html', '/guides.html']) {
    await page.goto(url);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.headerShifts),url).toEqual([]);
    const button = page.locator('.site-menu-toggle');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('.site-header .nav')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded','false');
  }
});

test('navigation and language choices remain available with JavaScript disabled', async ({browser}) => {
  const context = await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  const page = await context.newPage();
  for (const entry of pages.filter(p => p.family !== 'error')) {
    await page.goto(`http://127.0.0.1:4173${entry.pathname}`);
    await expect(page.locator('.site-menu-toggle')).toBeHidden();
    for (const link of await page.locator('.site-header .nav a').all()) await expect(link).toBeVisible();
    if(entry.translationKey) await expect(page.locator('.language-noscript a')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),entry.output).toBe(true);
  }
  await context.close();
});

test('SpawnPK calculator handles limits, estimates and real clipboard copying in both languages', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  for (const url of ['/spawnpk-gold.html','/es/spawnpk-gold.html']) {
    await page.goto(url);
    const quoteBox = await page.locator('.spk-quote').boundingBox();
    const sellerBox = await page.locator('.spk-about-seller').boundingBox();
    expect(quoteBox.y).toBeLessThan(sellerBox.y);
    expect(await page.locator('.spk-button').first().evaluate(node => getComputedStyle(node).minHeight)).toBe('48px');
    const input = page.locator('#spawnpk-amount');
    for (const amount of ['5','10','1000']) {
      await input.fill(amount);
      await expect(input).toHaveAttribute('aria-invalid','false');
      await expect(page.locator('#spawnpk-order-message')).toContainText(`${amount}T`);
      const total = (await page.locator('#spawnpk-estimate-value').textContent()).split('·')[1].replace(/\D/g,'');
      expect(total).toBe({'5':'45','10':'90','1000':'9000'}[amount]);
      const bags = (await page.locator('#spawnpk-bag-total').textContent()).split('×')[0].replace(/\D/g,'');
      expect(bags).toBe({'5':'50000','10':'100000','1000':'10000000'}[amount]);
      await page.locator('[data-copy-target="spawnpk-order-message"]').first().click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`${amount}T`);
    }
    await input.fill('4');
    await expect(input).toHaveAttribute('aria-invalid','true');
    await expect(page.locator('#spawnpk-amount-error')).toBeVisible();
    for (const button of await page.locator('[data-copy-target="spawnpk-order-message"]').all()) await expect(button).toBeDisabled();
  }
});

test('representative pages have no serious accessibility violations', async ({page}) => {
  const failures = [];
  for (const url of ['/', '/es/', '/spawnpk-gold.html','/es/spawnpk-gold.html','/spawnpk-starter-guide.html','/roat-pkz-starter-guide.html','/guides.html','/impact-gold.html']) {
    await page.goto(url);
    await page.evaluate(axe.source);
    const violations = await page.evaluate(async () => (await window.axe.run()).violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => ({id:v.id,nodes:v.nodes.map(n => n.target)})));
    if(violations.length) failures.push({url,violations});
  }
  expect(failures).toEqual([]);
});

test('capture responsive pages for visual review', async ({page},testInfo) => {
  for(const width of [360,768,1280]) {
    await page.setViewportSize({width,height:900});
    for(const url of ['/','/es/','/spawnpk-gold.html','/es/spawnpk-gold.html','/impact-gold.html']) {
      await page.goto(url);
      await page.screenshot({path:testInfo.outputPath(`${url.replaceAll('/','-') || 'home'}-${width}.png`),fullPage:true});
    }
  }
});
