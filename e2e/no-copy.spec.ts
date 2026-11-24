import { test, expect } from '@playwright/test';
test('the glass never shows aroma words, and the sheet shows no aroma images', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=5');
  const names = await page.evaluate(async () => {
    const { instance } = await import('/src/data/instance.ts');
    const { wineProfile } = await import('/src/data/wines/index.ts');
    const { descriptor } = await import('/src/data/taxonomy.ts');
    const inst = instance(wineProfile('sancerre'), { seed: 5, nowYear: new Date().getFullYear() });
    return inst.aromas.map((a) => descriptor(a.descriptor).name);
  });
  await page.getByRole('button', { name: 'Start tasting' }).click();
  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Swirl' }).click(); await page.waitForTimeout(2600); await page.getByRole('button', { name: 'Bring to nose' }).click(); await page.waitForTimeout(1500); }
  const glassText = await page.locator('[data-glass]').innerText();
  for (const name of names) expect(glassText).not.toContain(name);
  await page.getByRole('button', { name: 'Show sheet' }).click();
  await expect(page.getByRole('region', { name: 'Aroma components' }).locator('img')).toHaveCount(0);
});
