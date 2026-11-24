import { test, expect } from '@playwright/test';
test('a replayed swirl trace runs through the real detectors', async ({ page }) => {
  await page.goto('/?manual=1&debug=1&replay=synthetic-swirl&wine=sancerre&seed=1');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await expect(page.getByText(/swirls: 1/)).toBeVisible({ timeout: 5000 });
});
