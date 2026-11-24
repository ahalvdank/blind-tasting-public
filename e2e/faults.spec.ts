import { test, expect } from '@playwright/test';
import { fillSheet, perfect } from './helpers';

test('a corked wine leads the nose with its fault and masks the fruit', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42&fault=cork-taint');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Swirl' }).click();
  await page.waitForTimeout(2700);
  await page.getByRole('button', { name: 'Bring to nose' }).click();
  const generic = page.locator('[data-generic-category]');
  await expect(generic.first()).toHaveAttribute('data-generic-category', 'cork-taint', { timeout: 6000 });
  await expect(generic.first()).not.toHaveAttribute('data-masked', 'true');
  for (const fruit of ['citrus-fruit', 'tree-fruit']) await expect(page.locator(`[data-generic-category="${fruit}"]`)).toHaveAttribute('data-masked', 'true');
  const grass = page.locator('[data-generic-category="barnyard"]');
  await expect(grass).toBeVisible();
  await expect(grass).not.toHaveAttribute('data-masked', 'true');
  const size = (sel: string) => page.locator(sel).locator('[data-token]').evaluate((el) => el.getBoundingClientRect().width);
  expect(await size('[data-generic-category="cork-taint"]') - await size('[data-generic-category="citrus-fruit"]')).toBeCloseTo(16 / 3, 0);
});

test('a perfect sheet on a corked wine scores 24 / 24, and Results names the fault', async ({ page }) => {
  await page.goto('/?manual=1&wine=rioja-gran-reserva&seed=42&mode=practice&fault=cork-taint');
  const { inst, answers } = await perfect(page, 'rioja-gran-reserva', 'cork-taint');
  expect(inst.healthy).toBe(false);
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await fillSheet(page, answers, inst);
  await page.getByRole('button', { name: 'Submit sheet' }).click();
  await page.getByRole('button', { name: 'Confirm submit' }).click();
  await expect(page.getByText('24 / 24')).toBeVisible();
  const healthy = page.locator('.result-line').filter({ has: page.getByRole('heading', { name: 'Healthy' }) });
  await expect(healthy).toContainText('No (cork taint)');
  const quality = page.locator('.result-line').filter({ has: page.getByRole('heading', { name: 'Quality' }) });
  await expect(quality).toContainText('a faulted wine (cork taint) is poor');
});

test('the sheet offers the fault aromas under Faults', async ({ page }) => {
  await page.goto('/?manual=1&wine=rioja-gran-reserva&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Show sheet' }).click();
  const faults = page.locator('.aroma-family').filter({ has: page.getByRole('heading', { name: 'Faults' }) });
  for (const name of ['Wet cardboard', 'Band-aid', 'Vinegar', 'Bruised apple', 'Stewed fruit'])
    await expect(faults.getByRole('button', { name, exact: true })).toBeVisible();
});
