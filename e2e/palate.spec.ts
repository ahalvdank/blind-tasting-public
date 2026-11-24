import { test, expect } from '@playwright/test';

test('a no-tannin white accepts a tongue drag without scrolling the page', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Sip' }).click();
  const tongue = page.locator('.palate-overlay');
  await expect(tongue).toHaveCSS('pointer-events', 'auto', { timeout: 7000 });
  await tongue.scrollIntoViewIfNeeded();
  const box = await tongue.boundingBox();
  expect(box).not.toBeNull();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.move(box!.x + box!.width * .33, box!.y + box!.height * .52);
  await page.mouse.down();
  await expect(tongue).toHaveAttribute('data-dragging', 'true');
  await expect(tongue).toHaveCSS('touch-action', 'none');
  await page.mouse.move(box!.x + box!.width * .68, box!.y + box!.height * .52, { steps: 4 });
  await expect.poll(async () => Number(await tongue.getAttribute('data-marker-x'))).toBeGreaterThan(.6);
  await page.mouse.move(box!.x + box!.width + 15, box!.y + box!.height * .52);
  await page.mouse.up();
  await expect(tongue).toHaveAttribute('data-dragging', 'false');
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
});

// iOS Safari paints a 40% black "tap highlight" over any touched element with handlers, so every fast drag on the
// full-width tongue flashed a dark box (Andrew, 2026-09-29). Desktop WebKit reports the property but never paints it.
test('touching the tongue or any control cannot flash the iOS tap highlight', async ({ page }) => {
  await page.goto('/?manual=1&wine=rioja-gran-reserva&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  for (const target of [page.locator('.palate-overlay'), page.getByRole('button', { name: 'Hold to inspect color' }), page.locator('body')])
    await expect(target).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)');
});
