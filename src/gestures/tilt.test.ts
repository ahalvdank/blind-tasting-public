import { rollOf, pitchOf, createTiltFilter, surfaceAngleCanvas } from './tilt';
import { DEFAULT_CALIBRATION } from './calibration';
import { upFor, synthStill, synthTilt, concat } from '../sensors/synthetic';
const deg = (d: number) => (d * Math.PI) / 180;
test.each([-60, -20, 0, 20, 60])('rollOf recovers %i degrees', (d) => expect(rollOf(upFor(deg(d)))).toBeCloseTo(deg(d), 6));
test.each([0, 30, 70])('pitchOf recovers %i degrees', (d) => expect(pitchOf(upFor(0, deg(d)))).toBeCloseTo(deg(d), 6));
test('filter converges to the new roll within 500 ms, and clamps at 70 degrees', () => {
  const f = createTiltFilter();
  let out = { rollRad: 0, pitchRad: 0 };
  for (const fr of concat(synthTilt(0, deg(30), 100), synthStill(500, { roll: deg(30) }))) out = f.push(fr, DEFAULT_CALIBRATION);
  expect(out.rollRad).toBeCloseTo(deg(30), 1);
  const g = createTiltFilter();
  for (const fr of synthStill(1000, { roll: deg(80) })) out = g.push(fr, DEFAULT_CALIBRATION);
  expect(out.rollRad).toBeCloseTo(deg(70), 6);
});
test('the canvas counter-rotates the liquid', () => expect(surfaceAngleCanvas(0.3)).toBe(-0.3));
