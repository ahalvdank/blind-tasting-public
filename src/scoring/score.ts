import { country, region, wineOption } from '../data/answers';
import { descriptor } from '../data/taxonomy';
import { fault } from '../data/faults';
import type { WineInstance } from '../data/types';
import { labelOf, scalePoints, type ScaleId } from './scales';
import { scoreAromas } from './aroma';
import { LINES, LINE_ORDER, SCORING } from './config';
import type { LineId, LineScore, RoundAnswers, ScoreReport, Section } from './types';

const NO = 'No answer';
type LineResult = { points: number; call: string; truth: string; why: string };
const exact = (ok: boolean, call: string, truth: string): LineResult =>
  ({ points: ok ? 1 : 0, call, truth, why: ok ? 'Exact' : 'Wrong' });
const scale = (id: ScaleId, truth: number, call?: number): LineResult => {
  if (call === undefined) return { points: 0, call: '', truth: labelOf(id, truth), why: NO };
  const pts = scalePoints(id, truth, call);
  return { points: pts, call: labelOf(id, call), truth: labelOf(id, truth), why: pts === 1 ? 'Exact' : pts === 0.5 ? 'One step off: half credit' : 'Wrong' };
};
const tenths = (t: number) => (t / 10).toFixed(1);

export function scoreRound(a: RoundAnswers, w: WineInstance): ScoreReport {
  const white = w.color === 'white';
  const s = w.structure;
  const aroma = scoreAromas(a.aromas, w.aromas.map((x) => x.descriptor), w.list);
  const parts = {} as Record<LineId, LineResult>;
  const put = (id: LineId, p: LineResult, answered: boolean) => { parts[id] = answered ? p : { ...p, points: 0, call: '', why: NO }; };

  put('wine', { ...exact(a.wine === w.answer.wine, a.wine ? wineOption(a.wine).name : '', wineOption(w.answer.wine).name), points: a.wine === w.answer.wine ? 2 : 0 }, a.wine !== undefined);
  put('country', exact(a.country === w.answer.country, a.country ? country(a.country).name : '', country(w.answer.country).name), a.country !== undefined);
  {
    const truth = region(w.answer.region);
    const isParent = a.region !== undefined && truth.parent === a.region;
    const pts = a.region === truth.id ? 1 : isParent ? SCORING.regionParentCredit : 0;
    put('region', { points: pts, call: a.region ? region(a.region).name : '', truth: truth.name,
      why: pts === 1 ? 'Exact' : isParent ? 'Parent region: half credit' : 'Wrong' }, a.region !== undefined);
  }
  {
    const truth = w.vintage === 'NV' ? 'NV' : String(w.vintage);
    const v = a.vintage;
    let p: LineResult;
    if (v === 'NV' || v === undefined) p = exact(v === 'NV' && w.vintage === 'NV', v ?? '', truth);
    else if (v.hi - v.lo > SCORING.vintageMaxSpan) p = { points: 0, call: `${v.lo}-${v.hi}`, truth, why: 'Range wider than 2 years' };
    else p = exact(w.vintage !== 'NV' && v.lo <= w.vintage && w.vintage <= v.hi, `${v.lo}-${v.hi}`, truth);
    put('vintage', p, v !== undefined);
  }
  {
    const r = a.abv; const t = s.abvTenths;
    const p: LineResult = !r ? { points: 0, call: '', truth: `${tenths(t)}%`, why: NO }
      : r.hi - r.lo > SCORING.abvMaxSpanTenths ? { points: 0, call: `${tenths(r.lo)}-${tenths(r.hi)}%`, truth: `${tenths(t)}%`, why: 'Range wider than 0.5%' }
      : exact(r.lo <= t && t <= r.hi, `${tenths(r.lo)}-${tenths(r.hi)}%`, `${tenths(t)}%`);
    put('abv', p, r !== undefined);
  }
  put('intensity', scale(white ? 'whiteIntensity' : 'redIntensity', w.appearance.intensityPos, a.intensityPos), a.intensityPos !== undefined);
  put('hue', scale(white ? 'whiteHue' : 'redHue', w.appearance.huePos, a.huePos), a.huePos !== undefined);
  {
    const truth = w.faultId === null ? 'Yes' : `No (${fault(w.faultId).name})`;
    put('healthy', exact(a.healthy === w.healthy, a.healthy === undefined ? '' : a.healthy ? 'Yes' : 'No', truth), a.healthy !== undefined);
  }
  put('aromaIntensity', scale('aromaIntensity', w.aromaIntensityPos, a.aromaIntensityPos), a.aromaIntensityPos !== undefined);
  parts.aromas = {
    points: aroma.points, call: a.aromas.map((d) => descriptor(d).name).join(', '),
    truth: w.aromas.map((x) => descriptor(x.descriptor).name).join(', '),
    why: a.aromas.length === 0 ? NO : `${aroma.matched} matched, ${aroma.wrong} wrong: min(6, ${aroma.matched}) - ${aroma.wrong} = ${aroma.points}`,
  };
  put('carbonation', exact(a.carbonation === s.carbonation, a.carbonation ?? '', s.carbonation), a.carbonation !== undefined);
  put('dryness', scale('dryness', s.drynessPos, a.drynessPos), a.drynessPos !== undefined);
  put('acidity', scale('acidity', s.acidityPos, a.acidityPos), a.acidityPos !== undefined);
  if (s.tanninPos === null || a.tanninPos === 'NA' || a.tanninPos === undefined) {
    const truth = s.tanninPos === null ? 'NA' : labelOf('tannin', s.tanninPos);
    const call = a.tanninPos === undefined ? '' : a.tanninPos === 'NA' ? 'NA' : labelOf('tannin', a.tanninPos);
    put('tannin', exact(call === truth, call, truth), a.tanninPos !== undefined);
  } else put('tannin', scale('tannin', s.tanninPos, a.tanninPos), true);
  put('body', scale('body', s.bodyPos, a.bodyPos), a.bodyPos !== undefined);
  put('alcohol', scale('alcohol', s.alcoholPos, a.alcoholPos), a.alcoholPos !== undefined);
  {
    const q = exact(a.quality === w.quality, a.quality ?? '', w.quality);
    put('quality', { ...q, why: `${q.why}: ${w.qualityReason}` }, a.quality !== undefined);
  }
  put('readiness', exact(a.readiness === w.readiness, a.readiness ?? '', w.readiness), a.readiness !== undefined);
  const self: 0 | 1 = a.commentsSelfGrade && a.comments.trim() !== '' ? 1 : 0;
  parts.comments = { points: self, call: a.comments, truth: '', why: a.comments.trim() === '' ? NO : self ? 'Self-graded correct' : 'Self-graded incorrect' };

  const lines: LineScore[] = LINE_ORDER.map((id) => ({ line: id, ...LINES[id], ...parts[id] }));
  const bySection = {} as Record<Section, { points: number; max: number }>;
  for (const l of lines) {
    if (l.line === 'comments') continue;
    const b = (bySection[l.section] ??= { points: 0, max: 0 });
    b.points += l.points; b.max += l.max;
  }
  // Every point value is a multiple of 0.5, which binary floating point represents exactly, so these sums are exact.
  const autoPoints = lines.filter((l) => l.line !== 'comments').reduce((t, l) => t + l.points, 0);
  return { lines, bySection, autoPoints, autoMax: 24, selfGraded: { points: self, max: 1 }, aromaMarks: aroma.marks };
}
