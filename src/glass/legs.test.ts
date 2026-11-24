import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';
import { legParams } from './cues';
import { legStep, spawnLegs } from './legs';

const sancerre = instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026 });
const tawny = instance(wineProfile('tawny-10'), { seed: 1, nowYear: 2026 });

test('alcohol and residual sugar lengthen and thicken Tawny legs', () => {
  const dry = legParams(sancerre.structure);
  const sweet = legParams(tawny.structure);
  expect(sweet.count).toBeGreaterThan(dry.count);
  expect(sweet.speedMetresPerSec).toBeLessThan(dry.speedMetresPerSec);
  expect(sweet.thicknessMetres).toBeGreaterThan(dry.thicknessMetres);
  expect(sweet.lifetimeSec).toBeGreaterThan(dry.lifetimeSec);
});

test('residual sugar affects legs independently of dryness position', () => {
  const structure = sancerre.structure;
  const dry = legParams({ ...structure, residualSugarTenthsGPerL: 2, drynessPos: 0 });
  const sweet = legParams({ ...structure, residualSugarTenthsGPerL: 1000, drynessPos: 0 });
  expect(sweet.lifetimeSec).toBeGreaterThan(dry.lifetimeSec);
  expect(sweet.speedMetresPerSec).toBeLessThan(dry.speedMetresPerSec);
  expect(legParams({ ...structure, drynessPos: 6 })).toEqual(legParams(structure));
});

test('alcohol and residual sugar each move every leg property on their own', () => {
  const base = { ...sancerre.structure, abvTenths: 120, residualSugarTenthsGPerL: 20 };
  const reference = legParams(base);
  for (const [driver, changed] of [['alcohol', { ...base, abvTenths: 190 }], ['sugar', { ...base, residualSugarTenthsGPerL: 900 }]] as const) {
    const more = legParams(changed);
    expect(more.count, driver).toBeGreaterThan(reference.count);
    expect(more.speedMetresPerSec, driver).toBeLessThan(reference.speedMetresPerSec);
    expect(more.thicknessMetres, driver).toBeGreaterThan(reference.thicknessMetres);
    expect(more.lifetimeSec, driver).toBeGreaterThan(reference.lifetimeSec);
  }
});

test('all legs expire after their lifetime even when a background gap is long', () => {
  const params = legParams(sancerre.structure);
  const legs = spawnLegs(params, 0);
  expect(legs).toHaveLength(params.count);
  expect(legStep(legs, params, 60)).toHaveLength(0);
});

test('a new swirl starts a fresh deterministic cohort', () => {
  const params = legParams(tawny.structure);
  const first = legStep(spawnLegs(params, 0), params, 2);
  expect(first[0]!.distanceMetres).toBeGreaterThan(0);
  const second = spawnLegs(params, 2);
  expect(second).toHaveLength(params.count);
  expect(second[0]!.ageSec).toBe(0);
  expect(second[0]!.distanceMetres).toBe(0);
  expect(second.map((leg) => leg.azimuth)).toEqual(spawnLegs(params, 5).map((leg) => leg.azimuth));
  expect(new Set(second.map((leg) => leg.startOffsetMetres)).size).toBeGreaterThan(2);
  expect(new Set(second.map((leg) => leg.pace)).size).toBeGreaterThan(2);
});
