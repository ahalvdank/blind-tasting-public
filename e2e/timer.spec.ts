import { test, expect } from '@playwright/test';
test('the exam deadline survives a reload and auto-submits at zero', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-24T12:00:00Z') });
  await page.goto('/?manual=1&wine=sancerre&seed=1&mode=exam');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await expect(page.getByRole('timer')).toHaveText('6:00');
  await page.clock.fastForward(60_000);
  await expect(page.getByRole('timer')).toHaveText('5:00');
  await page.reload();
  await page.getByRole('button', { name: 'Resume round' }).click(); // a reload waits on Home; the deadline does not
  // The fake clock keeps running through the reload and the Resume tap, so allow a few seconds; what matters is
  // that the deadline was kept (never back to 6:00).
  await expect(page.getByRole('timer')).toHaveText(/^(5:00|4:5\d)$/);
  await page.clock.fastForward('05:01');
  await expect(page.getByText(/Time's up/)).toBeVisible();
});

test('a refresh offers Resume, and End round leaves nothing to resume', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=1');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  await page.getByRole('button', { name: 'Swirl' }).click();
  await expect(page.getByLabel('Gesture counts')).toContainText('Swirls: 1', { timeout: 6000 });
  await page.reload();
  await expect(page.getByText(/round in progress/i)).toBeVisible();
  await page.getByRole('button', { name: 'Resume round' }).click();
  await expect(page.getByLabel('Gesture counts')).toContainText('Swirls: 1');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(page.getByRole('button', { name: 'Start tasting' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start tasting' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume round' })).toHaveCount(0);
});
