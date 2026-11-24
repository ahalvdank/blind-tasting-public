import { expect, test } from '@playwright/test';
import sharp from 'sharp';

test('one-glass proof renders the seeded Sancerre in WebGL', async ({ page }) => {
  await page.goto('/?preview=glass&wine=sancerre&seed=42');
  await expect(page.getByTestId('glass-proof')).toBeVisible();
  await expect(page.getByTestId('glass-proof')).toHaveAttribute('data-wine', 'sancerre');
  const canvas = page.getByTestId('glass-proof').locator('canvas');
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute('data-ready', 'true'); // a real frame, not just the element
});

test('wine has visible pale lemon color inside the resting glass', async ({ page }) => {
  await page.goto('/?preview=glass&wine=sancerre&seed=42');
  const canvas = page.getByTestId('glass-proof').locator('canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(700);
  const png = await canvas.screenshot();
  const meta = await sharp(png).metadata();
  const pixels = await sharp(png).extract({
    left: Math.round(meta.width! * 0.4), top: Math.round(meta.height! * 0.42),
    width: Math.round(meta.width! * 0.2), height: Math.round(meta.height! * 0.13),
  }).removeAlpha().raw().toBuffer();
  let redMinusBlue = 0;
  for (let i = 0; i < pixels.length; i += 3) redMinusBlue += pixels[i]! - pixels[i + 2]!;
  expect(redMinusBlue / (pixels.length / 3)).toBeGreaterThan(8);
});

test('Rioja renders a darker red wine than Sancerre in the standard glass', async ({ page }) => {
  async function centerWine(id: string) {
    await page.goto(`/?preview=glass&wine=${id}&seed=42`);
    const canvas = page.getByTestId('glass-proof').locator('canvas');
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(650);
    const png = await canvas.screenshot();
    const meta = await sharp(png).metadata();
    const rgb = await sharp(png).extract({ left: Math.round(meta.width! * 0.49), top: Math.round(meta.height! * 0.49), width: 8, height: 8 })
      .removeAlpha().raw().toBuffer();
    const sum: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < rgb.length; i += 3) {
      sum[0] += rgb[i]!; sum[1] += rgb[i + 1]!; sum[2] += rgb[i + 2]!;
    }
    return sum.map((value) => value / (rgb.length / 3));
  }
  const white = await centerWine('sancerre');
  const red = await centerWine('rioja-gran-reserva');
  expect(red[0]).toBeLessThan(white[0]! - 15);
  expect(red[0]).toBeGreaterThan(red[1]! * 1.3);
});

test('the proof exposes a sampled frame rate for device review', async ({ page }) => {
  await page.goto('/?preview=glass&wine=sancerre&seed=42');
  const canvas = page.getByTestId('glass-proof').locator('canvas');
  await expect(canvas).toHaveAttribute('data-fps', /\d+/, { timeout: 8000 });
  expect(Number(await canvas.getAttribute('data-fps'))).toBeGreaterThan(0);
  await expect(page.getByTestId('glass-fps')).toContainText(/\d+ fps/);
});

test('switching through all four wines keeps one live WebGL scene', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?preview=glass&wine=sancerre&seed=42');
  for (const [label, id] of [
    ['Rioja', 'rioja-gran-reserva'], ['Champagne', 'champagne-nv'],
    ['Tawny', 'tawny-10'], ['Sancerre', 'sancerre'],
  ] as const) {
    await page.getByRole('button', { name: `Preview ${label}` }).click();
    await expect(page.getByTestId('glass-proof')).toHaveAttribute('data-wine', id);
    await expect(page.getByTestId('glass-proof').locator('canvas')).toHaveCount(1);
  }
  await expect(page.getByTestId('glass-proof').locator('canvas')).toHaveAttribute('data-fps', /\d+/, { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('the tasting round uses the same live WebGL glass', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42&mode=practice');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass]');
  await expect(glass.locator('canvas.glass-canvas')).toHaveAttribute('data-ready', 'true');
  await expect(glass.getByRole('status')).toHaveCount(0);
  await expect(glass.locator('canvas.glass-canvas')).toHaveAttribute('data-fps', /\d+/, { timeout: 8000 });
});
