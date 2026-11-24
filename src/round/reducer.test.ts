import { newRound, reduce, buildAromaReveals, roundInstance } from './reducer';
import type { RoundAction, RoundState } from './types';
import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';

const start = (wineId: string, extra: Partial<Parameters<typeof newRound>[0]> = {}) =>
  newRound({ id: 'r1', mode: 'practice', wineId, seed: 1, nowYear: 2026, startedAt: 0, ...extra });
const act = (s: RoundState, ...as: RoundAction[]) => as.reduce(reduce, s);
const SW = { type: 'swirl', t: 1, source: 'manual' } as const;
const SN = { type: 'sniff', t: 1, source: 'manual' } as const;
const step = (s: RoundState, id: string) => s.aromas.find((a) => a.descriptor === id)!.step;

test('an unswirled sniff shows only the first common primary, and only as a blur', () => {
  let s = act(start('sancerre'), SN);
  expect(step(s, 'grapefruit')).toBe(1);
  expect(s.aromas.filter((a) => a.step > 0)).toHaveLength(1);
  s = act(s, SN);
  expect(step(s, 'grapefruit')).toBe(1); // capped at generic until a swirl
});
test('after a swirl: blur resolves, commons surface, occasionals lag one sniff, then everything mutes', () => {
  let s = act(start('sancerre'), SN, SW, SN);
  expect(step(s, 'grapefruit')).toBe(2);
  expect(step(s, 'lemon')).toBe(1);
  expect(step(s, 'gooseberry')).toBe(0);
  s = act(s, SN);
  expect([step(s, 'grapefruit'), step(s, 'lemon'), step(s, 'gooseberry')]).toEqual([3, 2, 1]);
});
test('secondaries need 2 swirls, tertiaries 3', () => {
  let s = act(start('rioja-gran-reserva'), SW, SN);
  expect(step(s, 'vanilla')).toBe(0);
  s = act(s, SW, SN);
  expect(step(s, 'vanilla')).toBe(1);
  expect(step(s, 'leather')).toBe(0);
  s = act(s, SW, SN);
  expect(step(s, 'leather')).toBe(1);
});
test('a muted wine gives nothing unswirled', () => {
  const inst = { ...instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026 }), aromaIntensityPos: 0 };
  expect(buildAromaReveals(inst).every((a) => a.threshold >= 1)).toBe(true);
});
test('gestures are ignored unless the glass is the main view', () => {
  const s = act(start('sancerre'), { type: 'view', view: 'sheet' }, SW, SN, { type: 'sip', t: 1, source: 'sensor' });
  expect([s.swirls, s.sniffs, s.sips]).toEqual([0, 0, 0]);
});
test('every reveal logs its source', () => {
  const s = act(start('sancerre'), { type: 'swirl', t: 5, source: 'sensor' }, { type: 'sniff', t: 9, source: 'manual' });
  expect(s.reveals).toEqual([{ t: 5, kind: 'swirl', source: 'sensor' }, { t: 9, kind: 'sniff', source: 'manual' }]);
});
test('aroma answers are deduped and capped at 10', () => {
  const eleven = ['lemon', 'lemon', 'lime', 'apple', 'pear', 'peach', 'apricot', 'grass', 'hay', 'straw', 'flint', 'chalk'];
  const s = act(start('sancerre'), { type: 'answer', patch: { aromas: eleven } });
  expect(s.answers.aromas).toHaveLength(10);
  expect(new Set(s.answers.aromas).size).toBe(10);
});
test('after submit, nothing changes', () => {
  const s = act(start('sancerre'), { type: 'submit', t: 3, reason: 'user' });
  expect(act(s, SW, { type: 'answer', patch: { wine: 'riesling' } })).toBe(s);
  expect(s).toMatchObject({ phase: 'submitted', submitReason: 'user', submittedAt: 3 });
});
test('exam rounds get an absolute deadline; practice rounds do not', () => {
  expect(start('sancerre', { mode: 'exam', startedAt: 1000 }).deadline).toBe(361_000);
  expect(start('sancerre').deadline).toBeUndefined();
});
test('the instance is regenerated deterministically', () => {
  const s = start('tawny-10', { seed: 77 });
  expect(roundInstance(s)).toEqual(instance(wineProfile('tawny-10'), { seed: 77, nowYear: 2026 }));
});
