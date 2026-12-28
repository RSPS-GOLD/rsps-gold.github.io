import { test, expect } from '@playwright/test';
import { DISCORD } from '../../src/data/site.mjs';

const fields = ['discord-example-message', 'discord-sell-message', 'contact-username', 'contact-uid'];
const profile = 'a[data-action="discord-contact-card"]';
const essentials = [
  'h2', profile,
  ...fields.flatMap(id => [`#${id}`, `button[data-copy-target="${id}"]`]),
];

for (const path of ['/', '/es/']) {
  for (const width of [320, 390, 768, 1440]) {
    test(`homepage Discord templates and controls fit and remain actionable on ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 660 : 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path + '#contact');
      const contact = page.locator('#contact');
      const avatar = contact.locator('.account-name img');
      await avatar.evaluate(img => img.decode());
      await expect(avatar).toHaveAttribute('alt', '');
      // Only the Discord avatar needs an image, including on narrow screens.
      await expect(contact.locator('img')).toHaveCount(1);
      expect(await contact.evaluate(section => [null, '::before', '::after'].every(pseudo =>
        !getComputedStyle(section, pseudo).backgroundImage.includes('url(')
      ))).toBe(true);
      const link = contact.locator(profile);
      await expect(link).toHaveAttribute('href', DISCORD.profileUrl);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
      await expect(link).toHaveAccessibleName(/Discord/i);
      await expect(contact.locator('#contact-username')).toHaveText(DISCORD.username);
      await expect(contact.locator('#contact-uid')).toHaveText(DISCORD.userId);

      for (const selector of essentials) {
        const element = contact.locator(selector);
        await expect(element).toBeVisible();
        if (selector.startsWith('button')) {
          await expect(element).toHaveAccessibleName(path === '/' ? /copy/i : /copiar/i);
          await expect(element).toHaveAttribute('data-profile-copy', /\S/);
        }
      }

      const issues = await contact.evaluate(async (section, selectors) => {
        await document.fonts.ready;
        const errors = [];
        const boxes = [];
        for (const selector of selectors) {
          const node = section.querySelector(selector);
          const rect = node.getBoundingClientRect();
          if (rect.left < -1 || rect.right > document.documentElement.clientWidth + 1 ||
              (node.clientWidth && node.scrollWidth > node.clientWidth + 1) ||
              (node.clientHeight && node.scrollHeight > node.clientHeight + 1)) {
            errors.push(`${selector} overflows`);
          }
          for (const other of boxes) {
            if (Math.min(rect.right, other.rect.right) - Math.max(rect.left, other.rect.left) > 1 &&
                Math.min(rect.bottom, other.rect.bottom) - Math.max(rect.top, other.rect.top) > 1) {
              errors.push(`${selector} overlaps ${other.selector}`);
            }
          }
          boxes.push({ selector, rect });
        }
        return errors;
      }, essentials);
      expect(issues).toEqual([]);

      // Exercise pointer hit testing without opening Discord or changing the clipboard.
      for (const control of await contact.locator(profile + ', button[data-copy-target]').all()) {
        await control.click({ trial: true });
      }
      const help = contact.locator('details');
      await help.locator('summary').click();
      await expect(help.locator('p')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  }
}
