import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

/**
 * Mean absolute Laplacian of luma over the wine's own pixels (chroma > 28) while Look is held: printed strokes seen
 * through the wine add edges, wine deep enough to hide them adds few. Measured on the zoomed Look frame alone.
 */
async function textEdgesThroughWine(look: Buffer): Promise<number> {
  const { data, info } = await sharp(look).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const chroma = (i: number) => Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (chroma((y * width + x) * 3) > 28) { xs.push(x); ys.push(y); }
  const pct = (v: number[], q: number) => v.sort((a, b) => a - b)[Math.floor(q * (v.length - 1))]!;
  const [x0, x1, y0, y1] = [pct(xs, 0.05), pct(xs, 0.95), pct(ys, 0.05), pct(ys, 0.95)];
  const dx = Math.round((x1 - x0) / 6), dy = Math.round((y1 - y0) / 6);
  const luma = (x: number, y: number) => { const i = (y * width + x) * 3; return 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!; };
  let sum = 0, n = 0;
  for (let y = y0 + dy + 1; y < y1 - dy - 1; y++) for (let x = x0 + dx + 1; x < x1 - dx - 1; x++) {
    if (chroma((y * width + x) * 3) <= 28) continue;
    sum += Math.abs(4 * luma(x, y) - luma(x - 1, y) - luma(x + 1, y) - luma(x, y - 1) - luma(x, y + 1)); n++;
  }
  return sum / n;
}

async function lookTextEdges(page: Page, wine: string) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear()); // otherwise the previous wine's saved round resumes
  await page.goto(`/?manual=1&wine=${wine}&seed=42`);
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  await expect(glass).toHaveAttribute('data-ready', 'true');
  const look = page.getByRole('button', { name: 'Hold to inspect color' });
  await look.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' });
  await expect(glass).toHaveAttribute('data-look-progress', /^(1|0\.99\d)$/);
  const held = await glass.screenshot();
  await look.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' });
  return textEdgesThroughWine(held);
}

test('the tasting card appears only while Look is held, then the glass returns', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  const look = page.getByRole('button', { name: 'Hold to inspect color' });
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(0);
  await look.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' });
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(1);
  await expect(glass).toHaveAttribute('data-look-progress', /0\.[1-9]|1(?:\.0)?/);
  await look.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' });
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(0);
  await expect(glass).toHaveAttribute('data-look-progress', '0');
});

test('keyboard users can hold and release Look', async ({ page }) => {
  await page.goto('/?manual=1&wine=rioja-gran-reserva&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const look = page.getByRole('button', { name: 'Hold to inspect color' });
  await look.focus();
  await page.keyboard.down('Space');
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(1);
  await page.keyboard.up('Space');
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(0);
});

test('releasing Look after dragging off the button still ends the inspection', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const box = (await page.getByRole('button', { name: 'Hold to inspect color' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(1);
  await page.mouse.move(box.x + box.width / 2, box.y - 240, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText('A printed page', { exact: false })).toHaveCount(0);
});

test('the card text reads through pale Sancerre and is hidden behind deep Rioja', async ({ page }) => {
  const white = await lookTextEdges(page, 'sancerre');
  const red = await lookTextEdges(page, 'rioja-gran-reserva');
  expect(white).toBeGreaterThan(2 * red); // spec §6.1: legible through a pale white, faint or hidden behind a deep red
});
