import { test, expect } from '@playwright/test';

test('home loads in WebKit at phone size', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Blind tasting' })).toBeVisible();
});
