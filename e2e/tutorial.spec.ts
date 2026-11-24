import { test, expect, type Page } from '@playwright/test';

const card = (page: Page) => page.getByRole('region', { name: 'Tutorial' });
const expectDone = (page: Page) => expect(card(page).getByRole('status')).toHaveText(/Nice/, { timeout: 8000 });
const next = (page: Page) => card(page).getByRole('button', { name: 'Next' }).click();

test('a first-time player is taught every cue by doing it, and the tour is remembered', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?manual=1');
  await page.getByRole('button', { name: 'Start the tutorial' }).click();
  await expect(card(page)).toContainText('1 of 11');
  // The glass stays on screen with the card above it, and the bottom bar stays at the bottom.
  const bar = (await page.getByRole('button', { name: 'Show sheet' }).boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
  await next(page);

  const look = page.getByRole('button', { name: 'Hold to inspect color' });
  await look.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' });
  await expectDone(page);
  await look.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' });
  await next(page);

  await page.getByRole('button', { name: 'Swirl' }).click();
  await expectDone(page);
  await next(page);

  await page.getByRole('button', { name: 'Bring to nose' }).click();
  await expectDone(page);
  await next(page);

  await expect(card(page)).toContainText('More swirls, more aromas');
  await next(page);

  await expect(card(page)).toContainText('Faults');
  await next(page);

  await page.getByRole('button', { name: 'Sip' }).click();
  await expectDone(page);
  await next(page);

  const tongue = page.locator('.palate-overlay');
  await expect(tongue).toHaveCSS('pointer-events', 'auto', { timeout: 7000 });
  await tongue.scrollIntoViewIfNeeded();
  const box = (await tongue.boundingBox())!;
  await page.mouse.move(box.x + box.width * .35, box.y + box.height * .55);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, box.y + box.height * .55, { steps: 4 });
  await page.mouse.up();
  await expectDone(page);
  await next(page);

  await expect(card(page)).toContainText('Reading the tongue');
  await expect(card(page).getByRole('img', { name: /Tongue key/ })).toBeVisible();
  await next(page);

  await expect(card(page)).toContainText('Finish and conclusions');
  await next(page);

  await page.getByRole('button', { name: 'Show sheet' }).click();
  await expectDone(page);
  await card(page).getByRole('button', { name: 'Finish tutorial' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Submit sheet' })).toBeVisible(); // the round carries on

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(page.getByRole('button', { name: 'Start the tutorial' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Replay the tutorial' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Replay the tutorial' })).toBeVisible();
});

test('skipping the tutorial also stops it being offered', async ({ page }) => {
  await page.goto('/?manual=1');
  await page.getByRole('button', { name: 'Start the tutorial' }).click();
  await card(page).getByRole('button', { name: 'Skip tutorial' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('[data-glass] canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(page.getByRole('button', { name: 'Start the tutorial' })).toHaveCount(0);
});
