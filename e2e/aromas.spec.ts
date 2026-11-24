import { test, expect } from '@playwright/test';

test('generic aromas stay compact and muted photos remain inspectable', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Swirl' }).click();
  await page.waitForTimeout(2700);
  await page.getByRole('button', { name: 'Bring to nose' }).click();
  await page.waitForTimeout(1600);

  const generic = page.locator('[data-generic-category]');
  await expect(generic.first()).toBeVisible();
  expect(await generic.count()).toBeLessThan(10);
  // After a swirl a first-sniff cue hints at its category with that category's fixed photo cluster.
  for (const cue of await generic.all()) expect(await cue.locator('img').count()).toBeGreaterThanOrEqual(2);

  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Bring to nose' }).click();
    await page.waitForTimeout(1600);
  }
  const muted = page.locator('.aroma-muted').first();
  await expect(muted).toBeVisible();
  const before = await page.getByLabel('Gesture counts').textContent();
  await muted.dispatchEvent('pointerdown', { pointerType: 'touch' });
  await expect(muted).toHaveAttribute('data-inspecting', 'true');
  await muted.dispatchEvent('pointerup', { pointerType: 'touch' });
  await expect(muted).toHaveAttribute('data-inspecting', 'false');
  await muted.focus();
  await expect(muted).toHaveAttribute('data-inspecting', 'true');
  await muted.blur();
  await expect(muted).toHaveAttribute('data-inspecting', 'false');
  expect(await page.getByLabel('Gesture counts').textContent()).toBe(before);
  await expect(page.locator('[data-glass]')).not.toContainText('lemon');
});

test('a held muted aroma image cannot open the iOS image menu or be dragged out', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Swirl' }).click();
  await page.waitForTimeout(2700);
  for (let i = 0; i < 4; i++) { await page.getByRole('button', { name: 'Bring to nose' }).click(); await page.waitForTimeout(1600); }
  const muted = page.locator('.aroma-muted').first();
  await expect(muted).toBeVisible();
  // -webkit-touch-callout exists only in iOS WebKit, so desktop WebKit cannot report it; checked on the device.
  await expect(muted).toHaveCSS('-webkit-user-select', 'none');
  const image = muted.locator('img');
  if (await image.count()) {
    await expect(image).toHaveCSS('pointer-events', 'none');
    await expect(image).toHaveAttribute('draggable', 'false');
  }
});

test('a first sniff before any swirl gives no category hint', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Bring to nose' }).click();
  const generic = page.locator('[data-generic-category]');
  await expect(generic.first()).toBeVisible({ timeout: 6000 });
  await expect(generic.locator('img')).toHaveCount(0);
});
