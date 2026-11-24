import { test, expect, type Page } from '@playwright/test';
import { fillSheet, perfect } from './helpers';
import type { LogEntry } from '../src/debug/eventLog';

/** The exact payload the debug overlay's Export log button writes. */
async function exportedLog(page: Page): Promise<LogEntry[]> {
  return page.evaluate(async () => JSON.parse((await import('/src/debug/eventLog.ts')).log.toJSON()));
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

for (const wine of ['sancerre', 'rioja-gran-reserva', 'champagne-nv', 'tawny-10']) {
  test(`visual round stays playable for ${wine}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectPageErrors(page);
    await page.goto(`/?manual=1&wine=${wine}&seed=42&mode=practice`);
    const { inst, answers } = await perfect(page, wine);
    await page.getByRole('button', { name: 'Start tasting' }).click();
    const glass = page.locator('[data-glass] canvas.glass-canvas');
    await expect(glass).toHaveAttribute('data-ready', 'true');

    // Look: the card exists only while held.
    const look = page.getByRole('button', { name: 'Hold to inspect color' });
    const card = page.getByText('A printed page', { exact: false });
    await look.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' });
    await expect(card).toHaveCount(1);
    await expect(glass).toHaveAttribute('data-look-progress', /0\.[1-9]|1(?:\.0)?/);
    await look.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' });
    await expect(card).toHaveCount(0);
    await expect(glass).toHaveAttribute('data-look-progress', '0');

    // Swirl: legs appear and then expire, leaving a clean wall.
    await page.getByRole('button', { name: 'Swirl' }).click();
    await expect(glass).toHaveAttribute('data-legs', /[1-9]/, { timeout: 6000 });
    await expect(glass).toHaveAttribute('data-legs', '0', { timeout: 15000 });
    for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Swirl' }).click(); await page.waitForTimeout(2600); }

    // Nose: repeated sniffs leave a muted tile that can still be inspected without a sniff.
    for (let i = 0; i < 4; i++) { await page.getByRole('button', { name: 'Bring to nose' }).click(); await page.waitForTimeout(1500); }
    const muted = page.locator('.aroma-muted').first();
    await expect(muted).toBeVisible();
    const counts = await page.getByLabel('Gesture counts').textContent();
    await muted.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await expect(muted).toHaveAttribute('data-inspecting', 'true');
    await muted.dispatchEvent('pointerup', { pointerType: 'touch' });
    await expect(muted).toHaveAttribute('data-inspecting', 'false');
    expect(await page.getByLabel('Gesture counts').textContent()).toBe(counts);

    // Palate: sip, then drag the tongue marker across.
    await page.getByRole('button', { name: 'Sip' }).click();
    const tongue = page.locator('.palate-overlay');
    await expect(tongue).toHaveCSS('pointer-events', 'auto', { timeout: 7000 });
    await tongue.scrollIntoViewIfNeeded();
    const box = (await tongue.boundingBox())!;
    await page.mouse.move(box.x + box.width * .33, box.y + box.height * .52);
    await page.mouse.down();
    await expect(tongue).toHaveAttribute('data-dragging', 'true');
    await page.mouse.move(box.x + box.width * .68, box.y + box.height * .52, { steps: 4 });
    await expect.poll(async () => Number(await tongue.getAttribute('data-marker-x'))).toBeGreaterThan(.6);
    await page.mouse.up();
    await expect(tongue).toHaveAttribute('data-dragging', 'false');

    // Score with the live mini glass docked above the sheet.
    await fillSheet(page, answers, inst);
    const dock = page.getByRole('button', { name: 'Expand glass' });
    await expect(dock).toBeVisible();
    await expect(dock.locator('canvas')).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Submit sheet' }).click();
    await page.getByRole('button', { name: 'Confirm submit' }).click();
    await expect(page.getByText('24 / 24')).toBeVisible();

    const entries = await exportedLog(page);
    const infos = new Set(entries.filter((e) => e.kind === 'info').map((e) => e.msg));
    for (const msg of ['look-start', 'aroma-recheck', 'palate-drag', 'layout-switch']) expect(infos, msg).toContain(msg);
    expect(entries.some((e) => e.kind === 'fps')).toBe(true);
    expect(entries.filter((e) => e.kind === 'error')).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('losing the WebGL context mid-round keeps the round and sheet usable', async ({ page }) => {
  await page.goto('/?manual=1&wine=sancerre&seed=42&mode=practice');
  await page.getByRole('button', { name: 'Start tasting' }).click();
  const glass = page.locator('[data-glass] canvas.glass-canvas');
  await expect(glass).toHaveAttribute('data-ready', 'true');
  await expect.poll(() => glass.evaluate((el) => Boolean((el as HTMLCanvasElement).getContext('webgl2')))).toBe(true);
  const lose = await glass.evaluate((el) => {
    const ext = (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    return Boolean(ext);
  });
  expect(lose).toBe(true);
  await expect(page.locator('[data-glass]').getByRole('status')).toHaveText('Glass unavailable');
  await page.getByRole('button', { name: 'Swirl' }).click();
  await page.getByRole('button', { name: 'Show sheet' }).click();
  await page.getByLabel('Country').selectOption({ label: 'France' });
  await expect(page.getByLabel('Country')).toHaveValue('france');
  await expect(page.locator('[data-submit]')).toBeVisible();
  const lost = (await exportedLog(page)).filter((e) => e.msg === 'glass' && e.kind === 'error');
  expect(lost.map((e) => e.data)).toContain('context-lost');
});
