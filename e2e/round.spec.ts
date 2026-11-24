import { test, expect } from '@playwright/test';
import { fillSheet, perfect } from './helpers';

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`sheet keeps a live glass and answers at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?manual=1&wine=sancerre&seed=42&mode=exam');
    await page.getByRole('button', { name: 'Start tasting' }).click();
    await page.getByRole('button', { name: 'Show sheet' }).click();
    const dock = page.getByRole('button', { name: 'Expand glass' });
    await expect(dock).toBeVisible();
    await expect(dock.locator('canvas')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByRole('timer')).toBeVisible();
    const size = await dock.boundingBox();
    expect(size!.width).toBeGreaterThanOrEqual(100);
    expect(size!.height).toBeGreaterThanOrEqual(100);
    await page.getByLabel('Country').selectOption({ label: 'France' });
    const scroll = page.locator('.sheet-scroll');
    await scroll.evaluate((el) => { el.scrollTop = 450; });
    const saved = await scroll.evaluate((el) => el.scrollTop);
    expect(saved).toBeGreaterThan(0);
    await dock.click();
    await expect(page.getByRole('button', { name: 'Show sheet' })).toBeVisible();
    await page.getByRole('button', { name: 'Show sheet' }).click();
    await expect(page.getByLabel('Country')).toHaveValue('france');
    expect(await page.locator('.sheet-scroll').evaluate((el) => el.scrollTop)).toBeCloseTo(saved, 0);
    for (const control of [page.getByLabel('Grape / Wine', { exact: true }), page.locator('[data-submit]')]) {
      await control.scrollIntoViewIfNeeded();
      const a = await dock.boundingBox(), b = await control.boundingBox();
      const overlaps = a!.x < b!.x + b!.width && a!.x + a!.width > b!.x && a!.y < b!.y + b!.height && a!.y + a!.height > b!.y;
      expect(overlaps).toBe(false);
    }
  });
}

for (const wine of ['sancerre', 'rioja-gran-reserva', 'champagne-nv', 'tawny-10']) {
  test(`a perfect ${wine} round scores 24 / 24 through the manual controls`, async ({ page }) => {
    await page.goto(`/?manual=1&wine=${wine}&seed=42&mode=practice`);
    const { inst, answers } = await perfect(page, wine);
    await page.getByRole('button', { name: 'Start tasting' }).click();
    for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: 'Swirl' }).click(); await page.waitForTimeout(2600); }
    for (let i = 0; i < 4; i++) { await page.getByRole('button', { name: 'Bring to nose' }).click(); await page.waitForTimeout(1500); }
    await page.getByRole('button', { name: 'Sip' }).click(); await page.waitForTimeout(2600);
    await fillSheet(page, answers, inst);
    await page.getByRole('button', { name: 'Submit sheet' }).click();
    await page.getByRole('button', { name: 'Confirm submit' }).click();
    await expect(page.getByText('24 / 24')).toBeVisible();
  });
}
test('a wrong grape costs exactly 2', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  const { inst, answers } = await perfect(page, 'sancerre');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await fillSheet(page, { ...answers, wine: 'riesling' }, inst);
  await page.getByRole('button', { name: 'Submit sheet' }).click();
  await page.getByRole('button', { name: 'Confirm submit' }).click();
  await expect(page.getByText('22 / 24')).toBeVisible();
});

test('sheet round trips release each glass WebGL context', async ({ page }) => {
  test.setTimeout(90_000);
  const evictions: string[] = [];
  page.on('console', (m) => { if (/too many active WebGL contexts/i.test(m.text())) evictions.push(m.text()); });
  await page.goto('/?manual=1&wine=rioja-gran-reserva&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  for (let i = 0; i < 18; i++) { // WebKit keeps at most 16 live contexts per page
    await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Show sheet' }).click();
    await page.getByRole('button', { name: 'Expand glass' }).click();
  }
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
  expect(evictions).toEqual([]);
});

test('returning from the sheet shows the same glass at once, without reloading it', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  await expect(glass).toHaveAttribute('data-ready', 'true');
  await glass.evaluate((el) => { el.dataset.probe = 'kept'; });
  await page.getByRole('button', { name: 'Show sheet' }).click();
  await expect(page.locator('[data-mini-glass] canvas')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Expand glass' }).click();
  // No retrying wait: the glass must already be the drawn element it was before the sheet.
  expect(await page.locator('[data-glass] canvas.glass-canvas').evaluate((el) => [el.dataset.probe, el.dataset.ready, getComputedStyle(el).visibility])).toEqual(['kept', 'true', 'visible']);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`the Sheet control sits in thumb reach at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?manual=1&wine=sancerre&seed=42');
    await page.getByRole('button', { name: 'Start tasting' }).click();
    await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
    const box = (await page.getByRole('button', { name: 'Show sheet' }).boundingBox())!;
    expect(box.y).toBeGreaterThan(viewport.height * 0.75); // bottom quarter of the screen, before any scrolling
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  });
}
