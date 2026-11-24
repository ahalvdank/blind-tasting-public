import type { Page } from '@playwright/test';
import { labelOf, type ScaleId } from '../src/scoring/scales';
import type { RoundAnswers } from '../src/scoring/types';
import type { WineInstance } from '../src/data/types';

async function pickScale(page: Page, group: string, scale: ScaleId, pos: number) {
  const label = labelOf(scale, pos);
  const g = page.getByRole('radiogroup', { name: group });
  const mod = label.endsWith('+') ? '+' : label.endsWith('−') ? '−' : '';
  const base = mod ? label.slice(0, -1) : label;
  await g.getByRole('radio', { name: base, exact: true }).click();
  if (mod) await g.getByRole('button', { name: mod === '+' ? 'Nudge up' : 'Nudge down' }).click();
}

export async function fillSheet(page: Page, a: RoundAnswers, w: WineInstance) {
  const white = w.color === 'white';
  await page.getByRole('button', { name: 'Show sheet' }).click();
  await page.getByRole('radiogroup', { name: 'Hue' }).getByRole('radio', { name: labelOf(white ? 'whiteHue' : 'redHue', a.huePos!), exact: true }).click();
  await pickScale(page, 'Color intensity', white ? 'whiteIntensity' : 'redIntensity', a.intensityPos!);
  await page.getByRole('radiogroup', { name: 'Healthy' }).getByRole('radio', { name: a.healthy ? 'Yes' : 'No' }).click();
  await pickScale(page, 'Aroma intensity', 'aromaIntensity', a.aromaIntensityPos!);
  const aromaNames = await page.evaluate(async (ids) => {
    const { descriptor } = await import('/src/data/taxonomy.ts');
    return ids.map((id) => descriptor(id).name);
  }, a.aromas);
  for (const name of aromaNames) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Carbonation' }).getByRole('radio', { name: a.carbonation === 'NA' ? 'NA' : a.carbonation![0]!.toUpperCase() + a.carbonation!.slice(1) }).click();
  for (const [group, scale, pos] of [['Dryness', 'dryness', a.drynessPos], ['Acidity', 'acidity', a.acidityPos], ['Body', 'body', a.bodyPos], ['Alcohol level', 'alcohol', a.alcoholPos]] as const)
    await pickScale(page, group, scale, pos!);
  if (a.tanninPos === 'NA') await page.getByRole('radiogroup', { name: 'Tannin' }).getByRole('radio', { name: 'NA' }).click();
  else await pickScale(page, 'Tannin', 'tannin', a.tanninPos!);
  await page.getByLabel('Grape / Wine', { exact: true }).selectOption(a.wine!);
  await page.getByLabel('Country').selectOption(a.country!);
  await page.getByLabel('Region').selectOption(a.region!);
  if (a.vintage === 'NV') await page.getByRole('button', { name: 'NV' }).click();
  else {
    await page.getByLabel('Vintage from').fill(String(a.vintage!.lo));
    await page.getByLabel('Vintage from').blur();
    await page.getByLabel('Vintage to').fill(String(a.vintage!.hi));
    await page.getByLabel('Vintage to').blur();
  }
  await page.getByLabel('ABV from').fill((a.abv!.lo / 10).toFixed(1));
  await page.getByLabel('ABV from').blur();
  await page.getByLabel('ABV to').fill((a.abv!.hi / 10).toFixed(1));
  await page.getByLabel('ABV to').blur();
  await page.getByRole('radiogroup', { name: 'Quality' }).getByRole('radio', { name: new RegExp(a.quality!, 'i') }).click();
  const readiness = { drinkNow: 'Drink now', couldAge: 'Could age', needsAging: 'Needs aging', tired: 'Tired' } as const;
  await page.getByRole('radiogroup', { name: 'Readiness' }).getByRole('radio', { name: readiness[a.readiness!] }).click();
}

/**
 * Perfect answers for a seeded wine, computed by the app's own scoring helpers. `fault`: match a round started with
 * `&fault=`; leave it out for a round whose seed decides.
 */
export async function perfect(page: Page, wine: string, fault?: string | null): Promise<{ inst: WineInstance; answers: RoundAnswers }> {
  return page.evaluate(async ({ id, forced }) => {
    const { instance } = await import('/src/data/instance.ts');
    const { wineProfile } = await import('/src/data/wines/index.ts');
    const { perfectAnswers } = await import('/src/scoring/testing.ts');
    const inst = instance(wineProfile(id), { seed: 42, nowYear: new Date().getFullYear(), ...(forced === undefined ? {} : { fault: forced }) });
    return { inst, answers: perfectAnswers(inst) };
  }, { id: wine, forced: fault });
}
