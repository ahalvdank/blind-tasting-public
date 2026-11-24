import { instance } from '../data/instance';
import type { WineInstance } from '../data/types';
import { wineProfile } from '../data/wines';
import { SCORING } from '../scoring/config';
import { EMPTY_ANSWERS } from '../scoring/types';
import { EXAM_MS } from './timer';
import type { AromaReveal, Mode, RevealStep, RoundAction, RoundState } from './types';

const STAGE_THRESHOLD = { primary: 1, secondary: 2, tertiary: 3 } as const;
const MUTED_MAX_POS = 1; // Muted or Muted+ on the aroma intensity scale: an unswirled sniff gives nothing

export function buildAromaReveals(inst: WineInstance): AromaReveal[] {
  const first = inst.aromas.find((a) => a.stage === 'primary' && a.prevalence === 'common');
  const unswirledAllowed = inst.aromaIntensityPos > MUTED_MAX_POS;
  return inst.aromas.map((a) => {
    const isFirst = a === first && unswirledAllowed;
    return {
      descriptor: a.descriptor, stage: a.stage, prevalence: a.prevalence,
      threshold: isFirst ? 0 : STAGE_THRESHOLD[a.stage], genericCap: isFirst,
      wait: a.prevalence === 'occasional' ? 1 : 0, step: 0,
    };
  });
}

export const roundInstance = (s: RoundState): WineInstance =>
  instance(wineProfile(s.wineId), { seed: s.seed, nowYear: s.nowYear, fault: s.fault });

export function newRound(o: { id: string; mode: Mode; wineId: string; seed: number; nowYear: number; startedAt: number; fault?: string | null }): RoundState {
  const inst = instance(wineProfile(o.wineId), { seed: o.seed, nowYear: o.nowYear, fault: o.fault });
  return {
    v: 1, ...o, phase: 'tasting', view: 'glass', swirls: 0, sniffs: 0, sips: 0,
    aromas: buildAromaReveals(inst), answers: { ...EMPTY_ANSWERS, aromas: [] },
    deadline: o.mode === 'exam' ? o.startedAt + EXAM_MS : undefined, reveals: [],
  };
}

export function reduce(s: RoundState, a: RoundAction): RoundState {
  if (s.phase === 'submitted') return s;
  switch (a.type) {
    case 'swirl': case 'sniff': case 'sip': {
      if (s.view !== 'glass') return s;
      const reveals = [...s.reveals, { t: a.t, kind: a.type, source: a.source }];
      if (a.type === 'swirl') return { ...s, swirls: s.swirls + 1, reveals };
      if (a.type === 'sip') return { ...s, sips: s.sips + 1, lastSipAt: a.t, reveals };
      const aromas = s.aromas.map((r) => {
        if (s.swirls < r.threshold) return r;
        if (r.wait > 0) return { ...r, wait: r.wait - 1 };
        let next = Math.min(3, r.step + 1) as RevealStep;
        if (r.genericCap && s.swirls === 0) next = Math.min(next, 1) as RevealStep;
        return { ...r, step: next };
      });
      return { ...s, sniffs: s.sniffs + 1, aromas, reveals };
    }
    case 'answer': {
      const answers = { ...s.answers, ...a.patch };
      if (a.patch.aromas) answers.aromas = [...new Set(a.patch.aromas)].slice(0, SCORING.maxAromaMarks);
      return { ...s, answers };
    }
    case 'view': return { ...s, view: a.view };
    case 'submit': return { ...s, phase: 'submitted', submitReason: a.reason, submittedAt: a.t };
  }
}
