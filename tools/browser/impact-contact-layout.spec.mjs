import { test, expect } from '@playwright/test';

async function expectTextFits(contact, state) {
  const overflow = await contact.evaluate(async section => {
    await document.fonts.ready;
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page scrolls horizontally');
    // Check the text boxes themselves too. A clipped panel can hide overflow from the page.
    for (const box of section.querySelectorAll('h2, p, summary, button, a, #contact-uid, #contact-username')) {
      const rect = box.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      // Ignore decorative pseudo-elements and allow fonts to extend outside the line box.
      const range = document.createRange();
      range.selectNodeContents(box);
      const content = range.getBoundingClientRect();
      if (rect.left < -1 || rect.right > innerWidth + 1 ||
          content.left < rect.left - 1 || content.right > rect.right + 1 ||
          (getComputedStyle(box).overflowY !== 'visible' && box.scrollHeight > box.clientHeight + 1)) {
        issues.push(box.innerText);
      }
    }
    return issues;
  });
  expect(overflow, state).toEqual([]);
}

for (const path of ['/impact-gold.html', '/es/impact-gold.html']) {
  for (const [width, height] of [[320, 568], [390, 844], [740, 390], [1024, 768], [1440, 900], [1920, 1080]]) {
    test(`Impact contact stays readable with both disclosures open on ${path} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const contact = page.locator('#contact');
      const request = contact.locator('[data-contact-quote]');
      const message = request.locator('[data-final-message]');
      const guide = contact.locator('#safety details');

      await page.setViewportSize({ width, height });
      await page.goto(path + '#contact');
      await expect(contact.locator('[data-contact-intro]')).toBeVisible();
      const scene = contact.locator('.impact-bank img');
      await scene.evaluate(img => img.decode());
      if (width <= 980) {
        const requests = await page.evaluate(() => performance.getEntriesByType('resource')
          .filter(entry => entry.name.includes('/impact-bank-')).map(entry => new URL(entry.name).pathname));
        expect(requests).toEqual(['/assets/images/impact-bank-trade-700.webp']);
      }
      const initialScene = await scene.boundingBox();
      await expectTextFits(contact, 'initial contact');

      // Exercise a long valid quantity and the buyer's safety link with a live quote.
      await page.locator('[data-quote-amount]').fill('2146.999');
      await page.locator('#how-to-order a[href="#safety"]').click();
      await expect(contact.locator('#contact-uid')).toBeInViewport({ ratio: 1 });
      await expect(request.locator('summary')).toBeVisible();
      await expect(message).toBeHidden();
      await expect(guide.locator('p')).toBeHidden();
      await expectTextFits(contact, 'collapsed quote and ID guide');

      await guide.locator('summary').click();
      await request.locator('summary').click();
      await expect(message).toBeVisible();
      await expect(guide.locator('p')).toBeVisible();
      const expandedScene = await scene.boundingBox();
      expect(expandedScene.width).toBeCloseTo(initialScene.width, 0);
      expect(expandedScene.height).toBeCloseTo(initialScene.height, 0);
      await expectTextFits(contact, 'expanded quote and ID guide');

      await guide.locator('summary').click();
      await expect(guide.locator('p')).toBeHidden();
      await expect(message).toBeVisible();
      await page.locator('#sell a[href="#safety"]').click();
      await expect(contact.locator('[data-contact-sale]')).toBeVisible();
      await expectTextFits(contact, 'seller contact');
    });
  }
}
