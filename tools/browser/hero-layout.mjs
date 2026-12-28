import { expect } from '@playwright/test';

export async function checkHeroLayout(page) {
  await page.evaluate(() => document.fonts.ready);
  const layout = await page.locator('.gold-layout').evaluate(grid => {
    const copy = grid.querySelector('.gold-intro').getBoundingClientRect();
    const quote = grid.querySelector('.gold-quote-card').getBoundingClientRect();
    const players = getComputedStyle(grid, '::before');
    const scene = getComputedStyle(grid, '::after');
    const desktop = innerWidth > 980;
    return {
      desktop,
      gap: desktop ? quote.left - copy.right : quote.top - copy.bottom,
      offset: desktop ? quote.top - copy.top : quote.left - copy.left,
      players: [players.width, players.height, players.top, players.gridArea],
      scene: [scene.width, scene.height, scene.top, scene.gridArea],
      decorative: players.pointerEvents === 'none' && scene.pointerEvents === 'none',
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(layout.decorative).toBe(true);
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(Math.abs(layout.offset)).toBeLessThan(1);
  expect(layout.players[3]).toBe(layout.desktop ? '1 / 2 / 2 / 3' : '3 / 1 / 4 / 2');
  expect(layout.players[3]).toBe(layout.scene[3]);
  expect(parseFloat(layout.players[0])).toBeGreaterThan(175);
  expect(parseFloat(layout.players[1])).toBeGreaterThanOrEqual(150);
  expect(layout.gap).toBeGreaterThanOrEqual(layout.desktop ? 175 : 10);
  expect(layout.gap).toBeLessThanOrEqual(layout.desktop ? 320 : 24);
  return layout;
}
