import { test, expect } from '@playwright/test';

test('color cue pairs use the same WebGL glass as the tasting round', async ({ page }) => {
  await page.goto('/?debug=1');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await page.getByRole('button', { name: 'Cue check' }).click();
  await expect(page.getByRole('heading', { name: 'White intensity' })).toBeVisible();
  const glasses = page.locator('[data-cue-renderer="webgl"] canvas');
  await expect(glasses).toHaveCount(2);
  await expect(page.locator('[data-cue-renderer="webgl"] canvas[data-ready="true"]')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'A', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'A', exact: true }).click();
  await expect(page.getByText('2 / 96')).toBeVisible();
  await expect(glasses).toHaveCount(2);
  await expect(page.locator('[data-cue-renderer="webgl"] canvas[data-ready="true"]')).toHaveCount(2);
});
