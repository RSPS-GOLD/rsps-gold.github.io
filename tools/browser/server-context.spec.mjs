import { test, expect } from '@playwright/test';

for (const [slug, section, calculator, seller] of [
  ['impact', '#guides', '#server-quote-title', '#sell'],
  ['roat-pkz', '#source', '#server-quote-title', '#sell'],
  ['spawnpk', '#spk-why-buy', '#spk-rates', '#spk-sell'],
]) {
  for (const [lang, prefix] of [['en', '/'], ['es', '/es/']]) {
    const path = `${prefix}${slug}-gold.html`;
    test.describe(`${slug} gameplay advice (${lang})`, () => {
      test.use({ reducedMotion: 'reduce', viewport: { width: 320, height: 700 } });

      test('returning to the calculator or selling keeps the custom amount', async ({ page }) => {
        await page.goto(path);
        const amount = page.locator('.gold-entry input');
        await amount.fill('37');
        const actions = page.locator(`${section} .gold-decision .gold-links a`);
        for (const [index, target] of [calculator, seller].entries()) {
          const action = actions.nth(index);
          await expect(action).toHaveAttribute('href', target);
          await action.click();
          await expect(page).toHaveURL(url => url.hash === target);
          await expect(index === 0 ? amount : page.locator(`${seller} h2`)).toBeInViewport();
          await expect(amount).toHaveValue('37');
        }
      });

      test.describe('without JavaScript', () => {
        test.use({ javaScriptEnabled: false });

        test('localized advice and server guides fit a narrow phone', async ({ page }) => {
          await page.goto(path + section);
          const advice = page.locator(section);
          await expect(advice.locator('h2')).toBeInViewport();
          const decision = advice.locator('.gold-decision');
          await expect(decision.locator('p')).toBeVisible();
          await expect(decision.locator(`a[href="${calculator}"]`)).toBeVisible();
          await expect(decision.getByRole('link', { name: lang === 'es' ? /vend/i : /sell/i })).toBeVisible();
          const guides = advice.locator('a[href*="-guide.html"]');
          await expect(guides.first()).toBeVisible();
          for (const guide of await guides.all()) {
            await expect(guide).toHaveAttribute('href', new RegExp(`^/${slug}-`));
          }
          expect(await advice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        });
      });
    });
  }
}
