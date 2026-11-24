import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';
import { palateParams } from '../glass/cues';
import { FAULTS, faultAromas } from '../data/faults';
import { descriptor } from '../data/taxonomy';
import { actionDone, TUTORIAL_SEED, TUTORIAL_STEPS, TUTORIAL_WINE, type TutorialProgress } from './steps';

const zero: TutorialProgress = { looks: 0, swirls: 0, sniffs: 0, sips: 0, drags: 0, view: 'glass' };

test('each action step completes only on its own action, counted from when the step began', () => {
  const start = { ...zero, swirls: 2, sniffs: 1 };
  expect(actionDone('swirl', start, { ...start, swirls: 2 })).toBe(false);
  expect(actionDone('swirl', start, { ...start, swirls: 3 })).toBe(true);
  expect(actionDone('nose', start, { ...start, swirls: 3 })).toBe(false);
  expect(actionDone('nose', start, { ...start, sniffs: 2 })).toBe(true);
  expect(actionDone('look', start, { ...start, looks: 1 })).toBe(true);
  expect(actionDone('sip', start, { ...start, sips: 1 })).toBe(true);
  expect(actionDone('drag', start, { ...start, drags: 1 })).toBe(true);
  expect(actionDone('sheet', start, start)).toBe(false);
  expect(actionDone('sheet', start, { ...start, view: 'sheet' })).toBe(true);
});

test('the tour covers every cue in tasting order and ends on the sheet', () => {
  expect(TUTORIAL_STEPS.map((s) => s.action).filter(Boolean)).toEqual(['look', 'swirl', 'nose', 'sip', 'drag', 'sheet']);
  for (const step of TUTORIAL_STEPS) if (step.action) expect(step.tryIt, step.id).toBeTruthy();
});

test('the faults step names every fault aroma, so the tour and the data stay in step', () => {
  const body = TUTORIAL_STEPS.find((s) => s.id === 'faults')!.body.toLowerCase();
  for (const f of FAULTS) for (const id of [...new Set([...faultAromas(f.id, 'white'), ...faultAromas(f.id, 'red')])])
    expect(body, id).toContain(descriptor(id).name.toLowerCase());
});

test('the teaching wine shows the cues the tour describes', () => {
  const inst = instance(wineProfile(TUTORIAL_WINE), { seed: TUTORIAL_SEED, nowYear: 2026, fault: null });
  const cue = palateParams(inst.structure);
  expect(inst.color).toBe('red');
  expect(cue.grain).toBeGreaterThan(0); // tannin grit and lag
  expect(cue.droplets).toBeGreaterThan(0); // acidity
  expect(new Set(inst.aromas.map((a) => a.stage))).toEqual(new Set(['primary', 'secondary', 'tertiary']));
});
