import { synthStill, synthSwirl, concat, upFor, G } from './synthetic';
test('frame count and spacing follow hz', () => {
  expect(synthStill(1000).length).toBe(60);
  const f30 = synthStill(1000, { hz: 30 });
  expect(f30.length).toBe(30);
  expect(f30[1]!.t - f30[0]!.t).toBeCloseTo(1000 / 30, 6);
});
test('concat rebases timestamps so they increase', () => {
  const c = concat(synthStill(100), synthSwirl());
  for (let i = 1; i < c.length; i++) expect(c[i]!.t).toBeGreaterThan(c[i - 1]!.t);
});
test('upright up vector is +y with magnitude G', () => {
  expect(upFor(0)).toEqual({ x: -0, y: G, z: -0 });
});
