import { WINES, allowedAges } from '.';
import { instance } from '../instance';
import { faultAromas, faultsFor } from '../faults';
import { placementOf } from '../taxonomy';
import { region, wineOption, country } from '../answers';

describe.each(WINES.map((w) => [w.id, w] as const))('%s', (_id, w) => {
  const list = w.color === 'white' ? 'white' : 'red';
  test('answer ids exist and the region belongs to the country', () => {
    const option = wineOption(w.answer.wine);
    expect(country(w.answer.country)).toBeDefined();
    expect(region(w.answer.region).country).toBe(w.answer.country);
    expect(option.locations.find((l) => l.country === w.answer.country)?.regions).toContain(w.answer.region);
  });
  test('a descriptor appears in only one tier for this wine', () => {
    const ids = w.aromas.map((a) => a.descriptor);
    expect(new Set(ids).size).toBe(ids.length);
  });
  test('every aroma (and dried form) is on the wine\'s aroma list', () => {
    for (const a of w.aromas) {
      expect(placementOf(a.descriptor, list)).toBeDefined();
      if (a.driedForm) expect(placementOf(a.driedForm, list)).toBeDefined();
    }
  });
  test('at least 6 true aromas at every allowed age and fault', () => {
    for (const { vintage, age } of allowedAges(w, 2026)) for (const fault of [null, ...faultsFor(w).map((f) => f.id)]) {
      const r = instance(w, { seed: 1, nowYear: 2026, fault, ...(vintage === 'NV' ? { ageYears: age } : { vintage }) });
      expect(r.aromas.length).toBeGreaterThanOrEqual(6);
    }
  });
  test('a fault never repeats one of the wine\'s own aromas', () => {
    const own = new Set(w.aromas.flatMap((a) => [a.descriptor, a.driedForm].filter(Boolean)));
    for (const f of faultsFor(w)) for (const id of faultAromas(f.id, list)) expect(own.has(id), `${f.id}: ${id}`).toBe(false);
  });
  test('ranges are ordered', () => {
    expect(w.structure.abvTenths[0]).toBeLessThanOrEqual(w.structure.abvTenths[1]);
    expect(w.structure.residualSugarTenthsGPerL[0]).toBeLessThanOrEqual(w.structure.residualSugarTenthsGPerL[1]);
    expect(w.structure.residualSugarTenthsGPerL.every(Number.isInteger)).toBe(true);
    expect(w.aging.peak[0]).toBeLessThanOrEqual(w.aging.peak[1]);
  });
});
