import { calibrate, applyCalibration } from './calibration';
import { createTiltFilter } from './tilt';
import { synthStill, synthSwirl, G } from '../sensors/synthetic';
const invert = (fs: ReturnType<typeof synthStill>) => fs.map((f) => ({ ...f, up: { x: -f.up.x, y: -f.up.y, z: -f.up.z } }));
test('upright and still calibrates', () => {
  const r = calibrate(synthStill(2000));
  expect(r).toMatchObject({ ok: true, calibration: { inverted: false } });
});
test('a fully inverted runtime is detected and corrected', () => {
  const r = calibrate(invert(synthStill(2000)));
  expect(r.ok && r.calibration.inverted).toBe(true);
  if (r.ok) expect(applyCalibration(invert(synthStill(20))[0]!, r.calibration).up.y).toBeCloseTo(G, 6);
});
test('moving, flat, or too short is rejected', () => {
  expect(calibrate(synthSwirl({ turns: 5 }))).toEqual({ ok: false, reason: 'moving' });
  const flat = synthStill(2000).map((f) => ({ ...f, up: { x: 0, y: 0, z: G } }));
  expect(calibrate(flat)).toEqual({ ok: false, reason: 'notUpright' });
  expect(calibrate(synthStill(500))).toEqual({ ok: false, reason: 'noData' });
});

// Andrew, 2026-09-29: whatever pose you hold when motion starts is the zero point, including the usual reading
// angle with the phone leaned back; only a phone lying nearly flat has no defined roll to measure from.
const leanedBack = (deg: number, rollDeg = 0) => {
  const p = deg * Math.PI / 180, r = rollDeg * Math.PI / 180;
  return { x: Math.sin(r) * Math.cos(p) * G, y: Math.cos(r) * Math.cos(p) * G, z: Math.sin(p) * G };
};
test('a phone leaned back 60 degrees, as it is usually held, calibrates', () => {
  const frames = synthStill(2000).map((f) => ({ ...f, up: leanedBack(60) }));
  expect(calibrate(frames)).toMatchObject({ ok: true, calibration: { inverted: false } });
});
test('the calibrated pose reads as zero, and a turn from it reads as the turn', () => {
  const frames = synthStill(2000).map((f) => ({ ...f, up: leanedBack(55) }));
  const r = calibrate(frames);
  if (!r.ok) throw new Error('did not calibrate');
  const filter = createTiltFilter(1);
  expect(filter.push({ t: 0, up: leanedBack(55), accel: { x: 0, y: 0, z: 0 }, source: 'sensor' }, r.calibration).rollRad).toBeCloseTo(0, 6);
  const turned = filter.push({ t: 1000, up: leanedBack(55, 20), accel: { x: 0, y: 0, z: 0 }, source: 'sensor' }, r.calibration);
  expect(turned.rollRad * 180 / Math.PI).toBeCloseTo(-20, 3);
  const upright = createTiltFilter(1).push({ t: 0, up: leanedBack(20), accel: { x: 0, y: 0, z: 0 }, source: 'sensor' }, r.calibration);
  expect(upright.pitchRad * 180 / Math.PI).toBeCloseTo(35, 3); // brought 35 degrees toward upright from the zero pose
});
test('a phone lying nearly flat is still rejected', () => {
  const frames = synthStill(2000).map((f) => ({ ...f, up: leanedBack(80) }));
  expect(calibrate(frames)).toEqual({ ok: false, reason: 'notUpright' });
});
