import { instance, RIM_LEAD } from './instance';
import { WINES, wineProfile } from './wines';
import type { WineProfile } from './types';
import { mulberry32, randInt } from '../lib/rng';
import { FAULT_RATE, faultsFor } from './faults';

const NOW = 2026;
const make = (patch: Partial<WineProfile>): WineProfile => ({ ...wineProfile('sancerre'), ...patch });

test('deterministic per seed', () => {
  const p = wineProfile('rioja-gran-reserva');
  expect(instance(p, { seed: 9, nowYear: NOW })).toEqual(instance(p, { seed: 9, nowYear: NOW }));
});
test('vintage stays in range; NV age stays in apparentAge', () => {
  for (let s = 0; s < 200; s++) {
    const r = instance(wineProfile('rioja-gran-reserva'), { seed: s, nowYear: NOW });
    expect(r.vintage).toBeGreaterThanOrEqual(2010);
    expect(r.vintage).toBeLessThanOrEqual(2016);
    const c = instance(wineProfile('champagne-nv'), { seed: s, nowYear: NOW });
    expect(c.vintage).toBe('NV');
    expect(c.ageYears).toBeGreaterThanOrEqual(3);
    expect(c.ageYears).toBeLessThanOrEqual(5);
  }
});
test('a forced vintage outside the range throws', () => {
  expect(() => instance(wineProfile('sancerre'), { seed: 1, nowYear: NOW, vintage: 2019 })).toThrow(RangeError);
});
test('hue moves forward with age and the rim leads the core', () => {
  const p = wineProfile('sancerre');
  const young = instance(p, { seed: 1, nowYear: NOW, vintage: 2025 });
  const old = instance(p, { seed: 1, nowYear: NOW, vintage: 2021 });
  expect(old.appearance.hueValue).toBeGreaterThan(young.appearance.hueValue);
  expect(young.appearance.rimHueValue).toBeCloseTo(young.appearance.hueValue + RIM_LEAD, 10);
});
test('tertiaries only from tertiaryFrom', () => {
  const p = make({ vintage: { range: [2020, 2022] }, aging: { peak: [1, 5], tertiaryFrom: 5 },
    aromas: [...wineProfile('sancerre').aromas, { descriptor: 'petrol', prevalence: 'common', stage: 'tertiary' }] });
  expect(instance(p, { seed: 1, nowYear: NOW, vintage: 2022 }).aromas.some((a) => a.descriptor === 'petrol')).toBe(false); // age 4
  expect(instance(p, { seed: 1, nowYear: NOW, vintage: 2021 }).aromas.some((a) => a.descriptor === 'petrol')).toBe(true);  // age 5
});
test('fresh fruit turns into its dried form once tertiary, keeping its stage', () => {
  const r = instance(wineProfile('rioja-gran-reserva'), { seed: 1, nowYear: NOW, vintage: 2016 });
  const ids = r.aromas.map((a) => a.descriptor);
  expect(ids).toContain('dried-red-fruit');
  expect(ids).not.toContain('baked-red-fruit');
  expect(ids).toContain('prune');
  expect(ids).not.toContain('red-cherry');
  expect(r.aromas.find((a) => a.descriptor === 'prune')?.stage).toBe('primary');
});
test('tannin softens after tanninSoftensAfter', () => {
  expect(instance(wineProfile('rioja-gran-reserva'), { seed: 1, nowYear: NOW, vintage: 2016 }).structure.tanninPos).toBe(2);
  const p = { ...wineProfile('rioja-gran-reserva'), aging: { peak: [10, 25] as [number, number], tertiaryFrom: 6, tanninSoftensAfter: 12, tanninSoftening: 1 } };
  expect(instance(p, { seed: 1, nowYear: NOW, vintage: 2016 }).structure.tanninPos).toBe(3);
});
test('the spec default softens tannin by two positions when no override is given', () => {
  const rioja = wineProfile('rioja-gran-reserva');
  const p = { ...rioja, aging: { peak: rioja.aging.peak, tertiaryFrom: rioja.aging.tertiaryFrom, tanninSoftensAfter: 8 } };
  expect(instance(p, { seed: 1, nowYear: NOW, vintage: 2016 }).structure.tanninPos).toBe(1);
});
test.each([[6, 'needsAging'], [7, 'couldAge'], [9, 'couldAge'], [10, 'drinkNow'], [20, 'drinkNow'], [21, 'tired']])(
  'readiness at age %i is %s (peak 10-20)', (age, expected) => {
    const p = make({ vintage: { range: [2000, 2025] }, aging: { peak: [10, 20], tertiaryFrom: 99 } });
    expect(instance(p, { seed: 1, nowYear: NOW, vintage: NOW - age }).readiness).toBe(expected);
  });
test('ABV is integer tenths within range; alcoholPos follows the bands', () => {
  for (let s = 0; s < 100; s++) {
    const r = instance(wineProfile('tawny-10'), { seed: s, nowYear: NOW });
    expect(Number.isInteger(r.structure.abvTenths)).toBe(true);
    expect(r.structure.abvTenths).toBeGreaterThanOrEqual(195);
    expect(r.structure.abvTenths).toBeLessThanOrEqual(205);
    expect(r.structure.alcoholPos).toBe(6);
  }
});
test.each(['sancerre', 'rioja-gran-reserva', 'champagne-nv', 'tawny-10'])(
  '%s samples deterministic residual sugar in integer tenths of g/L after ABV', (id) => {
    const p = wineProfile(id);
    const [lo, hi] = p.structure.residualSugarTenthsGPerL;
    for (let seed = 0; seed < 100; seed++) {
      const actual = instance(p, { seed, nowYear: NOW });
      const rng = mulberry32(seed);
      if ('range' in p.vintage) randInt(rng, ...p.vintage.range);
      else randInt(rng, ...p.vintage.apparentAge);
      const expectedAbv = randInt(rng, ...p.structure.abvTenths);
      const expectedSugar = randInt(rng, lo, hi);
      expect(actual.structure.abvTenths).toBe(expectedAbv);
      expect(actual.structure.residualSugarTenthsGPerL).toBe(expectedSugar);
      expect(Number.isInteger(actual.structure.residualSugarTenthsGPerL)).toBe(true);
      expect(actual.structure.residualSugarTenthsGPerL).toBeGreaterThanOrEqual(lo);
      expect(actual.structure.residualSugarTenthsGPerL).toBeLessThanOrEqual(hi);
    }
  },
);
test('residual sugar is independent of the scored dryness position', () => {
  const p = wineProfile('sancerre');
  const values = Array.from({ length: 100 }, (_, seed) => instance(p, { seed, nowYear: NOW }));
  expect(new Set(values.map((v) => v.structure.residualSugarTenthsGPerL)).size).toBeGreaterThan(1);
  expect(new Set(values.map((v) => v.structure.drynessPos)).size).toBe(1);
});
describe('faults', () => {
  const rioja = wineProfile('rioja-gran-reserva');
  const healthy = instance(rioja, { seed: 5, nowYear: NOW, vintage: 2012, fault: null });
  const corked = instance(rioja, { seed: 5, nowYear: NOW, vintage: 2012, fault: 'cork-taint' });

  test('null forces a healthy wine', () => {
    expect(healthy.healthy).toBe(true);
    expect(healthy.faultId).toBeNull();
    expect(healthy.aromas.some((a) => a.masked)).toBe(false);
  });
  test('a faulted wine is not healthy and names its fault', () => {
    expect(corked.healthy).toBe(false);
    expect(corked.faultId).toBe('cork-taint');
  });
  test('the fault leads the nose as common primary aromas, ahead of the wine\'s own', () => {
    expect(corked.aromas.slice(0, 2)).toEqual([
      { descriptor: 'wet-cardboard', prevalence: 'common', stage: 'primary' },
      { descriptor: 'wet-dog', prevalence: 'common', stage: 'primary' },
    ]);
    expect(corked.aromas.slice(2).map((a) => a.descriptor)).toEqual(healthy.aromas.map((a) => a.descriptor));
  });
  test('fruit aromas are masked; everything else is untouched', () => {
    const masked = corked.aromas.filter((a) => a.masked).map((a) => a.descriptor);
    expect(masked).toEqual(['dried-red-fruit', 'prune']); // age 14: the fresh fruit has dried
    for (const a of corked.aromas.slice(2)) if (!a.masked) expect(a).toEqual(healthy.aromas.find((h) => h.descriptor === a.descriptor));
  });
  test('a faulted wine\'s quality is poor, and says why', () => {
    expect(healthy.quality).toBe('outstanding');
    expect(corked.quality).toBe('poor');
    expect(corked.qualityReason).toBe('a faulted wine (cork taint) is poor');
  });
  test('a fault changes nothing else: vintage, draws, structure, readiness, color', () => {
    const strip = (w: typeof healthy) => ({ ...w, aromas: [], healthy: true, faultId: null, quality: 'good', qualityReason: '' });
    expect(strip(corked)).toEqual(strip(healthy));
  });
  test('oxidation moves the hue browner by its shift, rim and all, and the scored hue follows', () => {
    const sancerre = wineProfile('sancerre');
    const fresh = instance(sancerre, { seed: 2, nowYear: NOW, vintage: 2023, fault: null });
    const oxidized = instance(sancerre, { seed: 2, nowYear: NOW, vintage: 2023, fault: 'oxidized' });
    expect(oxidized.appearance.hueValue).toBeCloseTo(fresh.appearance.hueValue + 1, 10);
    expect(oxidized.appearance.rimHueValue).toBeCloseTo(oxidized.appearance.hueValue + RIM_LEAD, 10);
    expect(oxidized.appearance.huePos).toBeGreaterThan(fresh.appearance.huePos);
    expect(oxidized.aromas[0]!.descriptor).toBe('bruised-apple');
  });
  test('only the oxidized fault moves color', () => {
    const tca = instance(wineProfile('sancerre'), { seed: 2, nowYear: NOW, vintage: 2023, fault: 'cork-taint' });
    const fresh = instance(wineProfile('sancerre'), { seed: 2, nowYear: NOW, vintage: 2023, fault: null });
    expect(tca.appearance).toEqual(fresh.appearance);
  });
  test('forcing a fault the wine does not allow throws', () => {
    expect(() => instance(wineProfile('sancerre'), { seed: 1, nowYear: NOW, fault: 'brett' })).toThrow(RangeError);
    expect(() => instance(wineProfile('tawny-10'), { seed: 1, nowYear: NOW, fault: 'oxidized' })).toThrow(RangeError);
    expect(() => instance(wineProfile('sancerre'), { seed: 1, nowYear: NOW, fault: 'corked' })).toThrow(RangeError);
  });
  test('the seed draws a fault after the other draws: rate first, then one of the allowed faults', () => {
    for (const p of WINES) for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      if ('range' in p.vintage) randInt(rng, ...p.vintage.range); else randInt(rng, ...p.vintage.apparentAge);
      randInt(rng, ...p.structure.abvTenths);
      randInt(rng, ...p.structure.residualSugarTenthsGPerL);
      const allowed = faultsFor(p);
      const expected = rng() < FAULT_RATE ? allowed[Math.floor(rng() * allowed.length)]!.id : null;
      expect(instance(p, { seed, nowYear: NOW }).faultId, `${p.id} seed ${seed}`).toBe(expected);
    }
  });
  test('about 8% of seeds draw a fault, and every allowed fault turns up', () => {
    for (const p of WINES) {
      const drawn = Array.from({ length: 4000 }, (_, seed) => instance(p, { seed, nowYear: NOW }).faultId);
      const rate = drawn.filter(Boolean).length / drawn.length;
      expect(rate, p.id).toBeGreaterThan(0.065);
      expect(rate, p.id).toBeLessThan(0.095);
      expect(new Set(drawn.filter(Boolean)), p.id).toEqual(new Set(faultsFor(p).map((f) => f.id)));
    }
  });
});
