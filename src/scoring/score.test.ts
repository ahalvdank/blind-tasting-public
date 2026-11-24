import { scoreRound } from './score';
import { perfectAnswers } from './testing';
import { EMPTY_ANSWERS } from './types';
import { WINES, allowedAges, wineProfile } from '../data/wines';
import { instance } from '../data/instance';
import { faultsFor } from '../data/faults';

const NOW = 2026;
const inst = (id: string, extra: object = {}) => instance(wineProfile(id), { seed: 1, nowYear: NOW, ...extra });
const line = (r: ReturnType<typeof scoreRound>, id: string) => r.lines.find((l) => l.line === id)!;

test('INVARIANT: a perfect response scores 24/24 on every wine, allowed age, fault, and seed', () => {
  for (const w of WINES) for (const { vintage, age } of allowedAges(w, NOW)) for (let seed = 1; seed <= 5; seed++)
    for (const fault of [undefined, null, ...faultsFor(w).map((f) => f.id)]) {
      const i = instance(w, { seed, nowYear: NOW, fault, ...(vintage === 'NV' ? { ageYears: age } : { vintage }) });
      const r = scoreRound(perfectAnswers(i), i);
      expect({ id: w.id, vintage, seed, fault, pts: r.autoPoints }).toEqual({ id: w.id, vintage, seed, fault, pts: 24 });
    }
});
describe('a faulted wine', () => {
  const corked = inst('sancerre', { fault: 'cork-taint' });
  test('scores Healthy only for No, and the answer names the fault', () => {
    expect(line(scoreRound({ ...perfectAnswers(corked), healthy: true }, corked), 'healthy')).toMatchObject({ points: 0, call: 'Yes', truth: 'No (cork taint)' });
    expect(line(scoreRound(perfectAnswers(corked), corked), 'healthy')).toMatchObject({ points: 1, truth: 'No (cork taint)' });
    const fresh = inst('sancerre', { fault: null });
    expect(line(scoreRound({ ...perfectAnswers(fresh), healthy: false }, fresh), 'healthy')).toMatchObject({ points: 0, truth: 'Yes' });
  });
  test('its fault aromas are true aromas; on a healthy wine they are wrong', () => {
    const marks = ['wet-cardboard', 'wet-dog'];
    expect(scoreRound({ ...EMPTY_ANSWERS, aromas: marks }, corked).aromaMarks.map((m) => m.outcome)).toEqual(['exact', 'exact']);
    const fresh = inst('sancerre', { fault: null });
    expect(scoreRound({ ...EMPTY_ANSWERS, aromas: marks }, fresh).aromaMarks.map((m) => m.outcome)).toEqual(['wrong', 'wrong']);
  });
  test('its quality answer is poor, and the line says why', () => {
    expect(line(scoreRound(perfectAnswers(corked), corked), 'quality')).toMatchObject({ points: 1, truth: 'poor', why: 'Exact: a faulted wine (cork taint) is poor' });
  });
});
test('Review Focus 5: an empty sheet scores 0 on every line with "No answer"', () => {
  const r = scoreRound(EMPTY_ANSWERS, inst('sancerre'));
  expect(r.lines).toHaveLength(19);
  expect(r.autoPoints).toBe(0);
  for (const l of r.lines.filter((x) => x.line !== 'aromas')) expect(l.why).toBe('No answer');
});
test('region: exact 1, parent 1/2, sibling 0', () => {
  const w = inst('sancerre');
  const pts = (region: string) => line(scoreRound({ ...perfectAnswers(w), region }, w), 'region').points;
  expect(pts('sancerre')).toBe(1);
  expect(pts('loire-valley')).toBe(0.5);
  expect(pts('pouilly-fume')).toBe(0);
});
test('vintage: 2-year span max; NV must be NV', () => {
  const w = inst('sancerre', { vintage: 2023 });
  const v = (vintage: { lo: number; hi: number } | 'NV') => line(scoreRound({ ...perfectAnswers(w), vintage }, w), 'vintage');
  expect(v({ lo: 2022, hi: 2024 }).points).toBe(1);
  expect(v({ lo: 2020, hi: 2023 })).toMatchObject({ points: 0, why: 'Range wider than 2 years' });
  expect(v('NV').points).toBe(0);
  const c = inst('champagne-nv');
  expect(line(scoreRound(perfectAnswers(c), c), 'vintage').points).toBe(1);
  expect(line(scoreRound({ ...perfectAnswers(c), vintage: { lo: 2021, hi: 2023 } }, c), 'vintage').points).toBe(0);
});
test('ABV range: 0.5% span max, inclusive ends, integer tenths', () => {
  const w = inst('sancerre');
  const t = w.structure.abvTenths;
  const a = (lo: number, hi: number) => line(scoreRound({ ...perfectAnswers(w), abv: { lo, hi } }, w), 'abv');
  expect(a(t - 5, t).points).toBe(1);
  expect(a(t, t + 5).points).toBe(1);
  expect(a(t - 3, t + 3)).toMatchObject({ points: 0, why: 'Range wider than 0.5%' });
  expect(a(t + 1, t + 6).points).toBe(0);
});
test('tannin NA is exact-only both ways', () => {
  const white = inst('sancerre');
  expect(line(scoreRound({ ...perfectAnswers(white), tanninPos: 3 }, white), 'tannin').points).toBe(0);
  const red = inst('rioja-gran-reserva');
  expect(line(scoreRound({ ...perfectAnswers(red), tanninPos: 'NA' }, red), 'tannin').points).toBe(0);
});
test('structure is half credit one step off; color is exact-only', () => {
  const w = inst('sancerre');
  const p = perfectAnswers(w);
  expect(line(scoreRound({ ...p, acidityPos: w.structure.acidityPos - 1 }, w), 'acidity')).toMatchObject({ points: 0.5, why: 'One step off: half credit' });
  expect(line(scoreRound({ ...p, huePos: w.appearance.huePos + 1 }, w), 'hue').points).toBe(0);
});
test('sections total 24 and the comments point is separate', () => {
  const w = inst('tawny-10');
  const r = scoreRound({ ...perfectAnswers(w), comments: 'Nutty, long finish', commentsSelfGrade: true }, w);
  expect(r.autoPoints).toBe(24);
  expect(r.selfGraded).toEqual({ points: 1, max: 1 });
  expect(Object.values(r.bySection).reduce((s, x) => s + x.max, 0)).toBe(24);
  expect(scoreRound({ ...perfectAnswers(w), comments: '', commentsSelfGrade: true }, w).selfGraded.points).toBe(0);
});

test('the quality line explains its answer in the cues the taster used', () => {
  const inst = instance(wineProfile('rioja-gran-reserva'), { seed: 42, nowYear: 2026 });
  const line = scoreRound(perfectAnswers(inst), inst).lines.find((l) => l.line === 'quality')!;
  expect(line.points).toBe(1);
  expect(line.why).toBe('Exact: 9 s finish (long), aromas in three stages');
});
