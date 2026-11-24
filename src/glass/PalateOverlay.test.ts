import { dragStep, palateStrength } from './PalateOverlay';
import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';
import { palateParams } from './cues';

test('sip cue ramps, holds, and fades at its configured finish', () => {
  expect(palateStrength(-1, 3000)).toBe(0);
  expect(palateStrength(500, 3000)).toBe(0.5);
  expect(palateStrength(2000, 3000)).toBe(1);
  expect(palateStrength(4500, 3000)).toBe(0.5);
  expect(palateStrength(6000, 3000)).toBe(0);
});

test('tannic drag marker follows the pointer more slowly', () => {
  expect(dragStep(0, 100, 0.1)).toBeLessThan(dragStep(0, 100, 0.3));
});

test('no-tannin white has no grit and its marker immediately follows a drag', () => {
  const sancerre = instance(wineProfile('sancerre'), { seed: 42, nowYear: 2026 });
  const cue = palateParams(sancerre.structure);
  expect(cue.grain).toBe(0);
  expect(cue.dragLag).toBe(1);
  expect(dragStep(0, 1, cue.dragLag)).toBe(1);
});

// Andrew, 2026-09-29: dragging across the Rioja showed no tannin at all; its grit was 1 px dots the tongue's own
// color. On a phone every level of tannin now shows as flecks at least ~2 px across, a dry haze and a scraped trail.
test('a Rioja Gran Reserva shows tannin you can see on a phone', () => {
  const rioja = instance(wineProfile('rioja-gran-reserva'), { seed: 42, nowYear: 2026, fault: null });
  const cue = palateParams(rioja.structure);
  expect(rioja.structure.tanninPos).toBe(2); // Medium-, after softening with age
  expect(cue.grain).toBeGreaterThanOrEqual(100);
  expect(cue.grainSize).toBeGreaterThanOrEqual(1.8);
  expect(cue.dryHaze).toBeGreaterThan(0);
  expect(cue.trail).toBeGreaterThan(0.3);
  expect(cue.dragLag).toBeLessThanOrEqual(0.25);
});

test('each tongue cue is clearly bigger at high than at low', () => {
  const s = instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026, fault: null }).structure;
  const lo = palateParams({ ...s, acidityPos: 0, drynessPos: 0, alcoholPos: 0, tanninPos: 0 });
  const hi = palateParams({ ...s, acidityPos: 6, drynessPos: 6, alcoholPos: 6, tanninPos: 6 });
  expect(hi.grain).toBeGreaterThanOrEqual(lo.grain * 4);
  expect(hi.grainSize).toBeGreaterThanOrEqual(lo.grainSize * 2);
  expect(hi.dragLag).toBeLessThanOrEqual(lo.dragLag / 3);
  expect(hi.droplets).toBeGreaterThanOrEqual(lo.droplets * 3);
  expect(hi.dropletSize).toBeGreaterThanOrEqual(lo.dropletSize * 2);
  expect(hi.heatWaves).toBeGreaterThan(lo.heatWaves);
  expect(hi.heatAlpha).toBeGreaterThanOrEqual(lo.heatAlpha * 2);
  expect(hi.glints).toBeGreaterThanOrEqual(12);
  expect(lo.glints).toBe(0); // bone dry: nothing at the tip
});

test('a wine with no tannin has no grit, haze or trail, and its marker keeps up', () => {
  const cue = palateParams({ ...instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026, fault: null }).structure, tanninPos: null });
  expect([cue.grain, cue.dryHaze, cue.trail]).toEqual([0, 0, 0]);
  expect(cue.dragLag).toBe(1);
});

test('tannic red has visible grit and more marker lag than white', () => {
  const rioja = instance(wineProfile('rioja-gran-reserva'), { seed: 42, nowYear: 2026 });
  const cue = palateParams(rioja.structure);
  expect(cue.grain).toBeGreaterThan(0);
  expect(cue.dragLag).toBeLessThan(1);
});

test('the tannin lag is the same on a 60 Hz and a 120 Hz display', () => {
  const settle = (hz: number) => {
    let x = 0;
    for (let frame = 0; frame < hz / 10; frame++) x = dragStep(x, 1, 0.3, 1000 / hz); // 100 ms of frames
    return x;
  };
  expect(settle(120)).toBeCloseTo(settle(60), 9);
  expect(settle(60)).toBeLessThan(1);
});

test('the tongue goes dark exactly when the finish ends, so counting it is a real cue', () => {
  for (const id of ['sancerre', 'rioja-gran-reserva', 'tawny-10']) {
    const inst = instance(wineProfile(id), { seed: 42, nowYear: 2026 });
    const cue = palateParams(inst.structure);
    const endMs = inst.structure.finishSec * 1000;
    expect(palateStrength(endMs - 100, cue.fadeMs), id).toBeGreaterThan(0);
    expect(palateStrength(endMs, cue.fadeMs), id).toBe(0);
  }
});
