import raw from './answers.json';
import type { AnswerSpace, Country, Region, WineGroup, WineOption } from './types';

export const ANSWERS = raw as AnswerSpace;
const find = <T extends { id: string }>(xs: T[], id: string, what: string): T => {
  const x = xs.find((v) => v.id === id);
  if (!x) throw new Error(`unknown ${what}: ${id}`);
  return x;
};
export const wineOption = (id: string): WineOption => find(ANSWERS.wines, id, 'wine');
export const country = (id: string): Country => find(ANSWERS.countries, id, 'country');
export const region = (id: string): Region => find(ANSWERS.regions, id, 'region');
export const regionsForCountry = (countryId: string): Region[] => ANSWERS.regions.filter((r) => r.country === countryId);
export const countriesForWine = (wineId: string): Country[] => wineOption(wineId).locations.map((l) => country(l.country));
export function regionsForWineCountry(wineId: string, countryId: string): Region[] {
  const location = wineOption(wineId).locations.find((l) => l.country === countryId);
  if (!location) return [];
  const allowed = new Set<string>();
  for (const id of location.regions) {
    let current: Region | undefined = region(id);
    while (current) {
      allowed.add(current.id);
      current = current.parent ? region(current.parent) : undefined;
    }
  }
  return ANSWERS.regions.filter((r) => allowed.has(r.id));
}
export function winesByGroup(): Record<WineGroup, WineOption[]> {
  const out: Record<WineGroup, WineOption[]> = { sparkling: [], white: [], red: [], fortified: [] };
  for (const w of ANSWERS.wines) out[w.group].push(w);
  return out;
}
