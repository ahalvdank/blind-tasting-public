import { expect, test } from '@playwright/test';

test('swirl legs appear, dissipate, and restart on the next swirl', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  await expect(glass).toHaveAttribute('data-legs', '0');
  await page.getByRole('button', { name: 'Swirl' }).click();
  await expect(glass).toHaveAttribute('data-wave', /0\.[1-9]/, { timeout: 6000 });
  await expect(glass).toHaveAttribute('data-swirl-offset', /0\.00[1-9]/, { timeout: 6000 });
  await expect(glass).toHaveAttribute('data-legs', /[1-9]/, { timeout: 6000 });
  await expect(glass).toHaveAttribute('data-legs', '0', { timeout: 12000 });
  await expect(glass).toHaveAttribute('data-swirl-offset', '0.000', { timeout: 12000 });
  expect(Number(await glass.getAttribute('data-fps'))).toBeGreaterThanOrEqual(50);
  await page.getByRole('button', { name: 'Swirl' }).click();
  await expect(glass).toHaveAttribute('data-legs', /[1-9]/, { timeout: 6000 });
});

test('returning from the sheet does not replay legs on an untouched glass', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  await page.getByRole('button', { name: 'Swirl' }).click();
  await expect(glass).toHaveAttribute('data-legs', /[1-9]/, { timeout: 6000 });
  await expect(glass).toHaveAttribute('data-legs', '0', { timeout: 15000 });
  await page.getByRole('button', { name: 'Show sheet' }).click();
  await page.getByRole('button', { name: 'Expand glass' }).click();
  const returned = page.locator('[data-glass] canvas.glass-canvas');
  await expect(returned).toHaveAttribute('data-legs', /\d/); // first frame drawn
  // Sample without retrying: a retrying assertion would simply wait out replayed legs as they drain.
  const samples: (string | null)[] = [];
  for (let i = 0; i < 15; i++) { samples.push(await returned.getAttribute('data-legs')); await page.waitForTimeout(100); }
  expect(samples).toEqual(Array(15).fill('0'));
});
