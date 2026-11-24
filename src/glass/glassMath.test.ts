import { hueColor } from './color';
import { legParams, palateParams } from './cues';
import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';

test('hue endpoints and interpolation', () => {
  expect(hueColor('white', 0)).toEqual([223, 231, 164]);
  expect(hueColor('red', 4)).toEqual([105, 58, 30]);
  expect(hueColor('white', 9)).toEqual(hueColor('white', 4)); // clamped
  const mid = hueColor('red', 0.5);
  expect(mid[0]).toBeGreaterThan(74); expect(mid[0]).toBeLessThan(109);
});
test('cue parameters rise with their structure level', () => {
  const s = instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026 }).structure;
  const lo = palateParams({ ...s, acidityPos: 0, drynessPos: 0, alcoholPos: 0, tanninPos: 0 });
  const hi = palateParams({ ...s, acidityPos: 6, drynessPos: 6, alcoholPos: 6, tanninPos: 6 });
  expect(hi.droplets).toBeGreaterThan(lo.droplets);
  expect(hi.glints).toBeGreaterThan(lo.glints);
  expect(hi.heatWaves).toBeGreaterThan(lo.heatWaves);
  expect(hi.grain).toBeGreaterThan(lo.grain);
  expect(hi.dragLag).toBeLessThan(lo.dragLag); // lower lerp factor = the marker lags more = more grip
  expect(palateParams({ ...s, tanninPos: null }).grain).toBe(0);
  expect(legParams({ ...s, abvTenths: 200 }).count).toBeGreaterThan(legParams({ ...s, abvTenths: 115 }).count);
});
