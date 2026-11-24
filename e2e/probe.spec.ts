import { test, expect, type Page } from '@playwright/test';

// The black-flash diagnostics (src/debug/probe.ts) must do what their names say, or a device test reads nothing.
async function sipOn(page: Page, query: string) {
  await page.goto(`/?manual=1&wine=rioja-gran-reserva&seed=42&fault=none${query}`);
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Sip' }).click();
  await expect(page.locator('.palate-overlay')).toHaveCSS('pointer-events', 'auto', { timeout: 7000 });
}
const tongueScale = (page: Page) => page.locator('.palate-overlay').evaluate((el) => (el as HTMLCanvasElement).width / el.clientWidth);

test('by default the tongue draws at the screen\'s resolution and the glass stays visible', async ({ page }) => {
  await sipOn(page, '');
  expect(await tongueScale(page)).toBeCloseTo(3, 1); // iPhone 15 emulation is 3x
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveCSS('visibility', 'visible');
});

test('probe=glass-hidden hides the glass while the tongue is up', async ({ page }) => {
  await sipOn(page, '&probe=glass-hidden');
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveCSS('visibility', 'hidden');
});

test('probe=tongue-1x draws the tongue at 1x', async ({ page }) => {
  await sipOn(page, '&probe=tongue-1x');
  expect(await tongueScale(page)).toBeCloseTo(1, 1);
});
