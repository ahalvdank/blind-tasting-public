import { descriptor, placementOf } from '../data/taxonomy';
import type { AromaList } from '../data/types';
import { SCORING } from './config';
import type { AromaMarkResult, AromaOutcome } from './types';

export function scoreAromas(marks: string[], truth: string[], list: AromaList) {
  const considered = [...new Set(marks)].slice(0, SCORING.maxAromaMarks);
  const pool = new Map<string, string[]>(); // group -> unclaimed true descriptors
  for (const t of truth) {
    const g = descriptor(t).group;
    pool.set(g, [...(pool.get(g) ?? []), t]);
  }
  const outcome = new Map<string, AromaOutcome>();
  for (const m of considered) { // pass 1: exact
    const left = pool.get(descriptor(m).group);
    const i = left?.indexOf(m) ?? -1;
    if (left && i >= 0) { left.splice(i, 1); outcome.set(m, 'exact'); }
  }
  for (const m of considered) { // pass 2: near-synonym
    if (outcome.has(m)) continue;
    const left = pool.get(descriptor(m).group);
    if (left && left.length > 0) { left.shift(); outcome.set(m, 'similar'); }
  }
  const trueCategories = new Set(truth.map((t) => placementOf(t, list)?.category));
  for (const m of considered) { // pass 3: neutral vs wrong
    if (outcome.has(m)) continue;
    outcome.set(m, trueCategories.has(placementOf(m, list)?.category) ? 'neutral' : 'wrong');
  }
  const results: AromaMarkResult[] = considered.map((d) => ({ descriptor: d, outcome: outcome.get(d)! }));
  const matched = results.filter((r) => r.outcome === 'exact' || r.outcome === 'similar').length;
  const wrong = results.filter((r) => r.outcome === 'wrong').length;
  const points = Math.max(0, Math.min(SCORING.aromaCap, matched) - SCORING.wrongPenalty * wrong);
  return { points, matched, wrong, marks: results };
}
