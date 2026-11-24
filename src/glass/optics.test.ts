import { glassPose, modelUrl } from './render/model';
import { createGestureEngine } from '../gestures/engine';
import { upFor } from '../sensors/synthetic';
const deg = (d: number) => d * Math.PI / 180;

test('glass pose is neutral at rest and clamps both axes to 70 degrees', () => {
  expect(glassPose(0, 0).roll).toBeCloseTo(0, 12);
  expect(glassPose(0, 0).pitch).toBeCloseTo(0, 12);
  const limit = 70 * Math.PI / 180;
  expect(glassPose(-Math.PI, -Math.PI)).toEqual({ roll: limit, pitch: -limit });
  expect(glassPose(Math.PI, Math.PI)).toEqual({ roll: -limit, pitch: limit });
});

// Andrew, 2026-09-29: the glass on screen tilts the way the phone does. three.js turns +z rotation counter-clockwise
// on screen (a lean to the left) and +x rotation brings the top toward the viewer.
test('a phone tilted left leans the glass left; tipped toward you, it tips toward you', () => {
  const engine = createGestureEngine();
  engine.push({ t: 0, up: upFor(0), accel: { x: 0, y: 0, z: 0 }, source: 'sensor' });
  const left = 0.5; // phone rolled 0.5 rad counter-clockwise, as the holder sees it: world up now has +x in device axes
  const g = 9.81;
  engine.push({ t: 16, up: { x: Math.sin(left) * g, y: Math.cos(left) * g, z: 0 }, accel: { x: 0, y: 0, z: 0 }, source: 'sensor' });
  for (let t = 32; t < 2000; t += 16) engine.push({ t, up: { x: Math.sin(left) * g, y: Math.cos(left) * g, z: 0 }, accel: { x: 0, y: 0, z: 0 }, source: 'sensor' });
  expect(glassPose(engine.live().rollRad, 0).roll).toBeGreaterThan(0.45);
  const towardYou = 0.4; // top edge tipped toward the holder: the screen faces down, so world up gains -z
  for (let t = 2000; t < 4000; t += 16) engine.push({ t, up: { x: 0, y: Math.cos(towardYou) * g, z: -Math.sin(towardYou) * g }, accel: { x: 0, y: 0, z: 0 }, source: 'sensor' });
  expect(glassPose(0, engine.live().pitchRad).pitch).toBeGreaterThan(0.35);
});

test('each M1 bowl resolves to its own Blender model', () => {
  expect(modelUrl('standard')).toBe('/glass/standard.glb');
  expect(modelUrl('flute')).toBe('/glass/flute.glb');
  expect(modelUrl('port')).toBe('/glass/port.glb');
  expect(() => modelUrl('copita')).toThrow(/copita/);
});

// Andrew, 2026-10-01: you shouldn't have to tilt the phone quite so far, but it should still take a real tilt.
test('the glass tilts one and a half times the phone, up to the 70 degree limit', () => {
  expect(glassPose(-deg(30), 0).roll).toBeCloseTo(deg(45), 9);
  expect(glassPose(0, deg(20)).pitch).toBeCloseTo(deg(30), 9);
  expect(glassPose(-deg(60), 0).roll).toBeCloseTo(deg(70), 9);
});
