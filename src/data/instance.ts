import { mulberry32, randInt } from '../lib/rng';
import { alcoholPositionFromAbv, positionOf, roundToPosition, type ScaleId } from '../scoring/scales';
import type { AromaList, InstanceAroma, Ordinal, Readiness, WineInstance, WineProfile } from './types';
import { FAULT_RATE, fault, faultAromas, faultsFor, type Fault } from './faults';
import { qualityFromCues } from './quality';
import { placementOf } from './taxonomy';

export const RIM_LEAD = 0.8;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const ord = (scale: ScaleId, o: Ordinal) => positionOf(scale, o.level, o.mod);

/** `fault`: leave it out to draw from the seed; `null` forces a healthy wine; an id forces that fault. */
export interface InstanceOptions { seed: number; nowYear: number; vintage?: number; ageYears?: number; fault?: string | null }

function chooseFault(p: WineProfile, opts: InstanceOptions, rng: () => number): Fault | null {
  const allowed = faultsFor(p);
  if (opts.fault === null) return null;
  if (opts.fault !== undefined) {
    if (!allowed.some((f) => f.id === opts.fault)) throw new RangeError(`${p.id}: fault ${opts.fault} is not allowed`);
    return fault(opts.fault);
  }
  if (rng() >= FAULT_RATE || allowed.length === 0) return null;
  return allowed[Math.floor(rng() * allowed.length)]!;
}

/** The fault leads the nose (common, primary, ahead of the wine's own aromas) and masks the fruit one level. */
function applyFault(own: InstanceAroma[], f: Fault | null, list: AromaList): InstanceAroma[] {
  if (!f) return own;
  const lead = faultAromas(f.id, list).map((descriptor): InstanceAroma => ({ descriptor, prevalence: 'common', stage: 'primary' }));
  return [...lead, ...own.map((a) => (placementOf(a.descriptor, list)?.family === 'fruit' ? { ...a, masked: true as const } : a))];
}

export function instance(p: WineProfile, opts: InstanceOptions): WineInstance {
  const rng = mulberry32(opts.seed);
  let vintage: number | 'NV';
  let age: number;
  if ('range' in p.vintage) {
    const [lo, hi] = p.vintage.range;
    vintage = opts.vintage ?? randInt(rng, lo, hi);
    if (vintage < lo || vintage > hi) throw new RangeError(`${p.id}: vintage ${vintage} outside ${lo}-${hi}`);
    age = opts.nowYear - vintage;
  } else {
    vintage = 'NV';
    age = opts.ageYears ?? randInt(rng, p.vintage.apparentAge[0], p.vintage.apparentAge[1]);
  }
  // Draw order is fixed (vintage, ABV, sugar, fault) so a seed keeps its wine when later draws are added.
  const abvTenths = randInt(rng, p.structure.abvTenths[0], p.structure.abvTenths[1]);
  const residualSugarTenthsGPerL = randInt(rng, ...p.structure.residualSugarTenthsGPerL);
  const f = chooseFault(p, opts, rng);

  const isWhite = p.color === 'white';
  const list: AromaList = isWhite ? 'white' : 'red';
  const hueScale: ScaleId = isWhite ? 'whiteHue' : 'redHue';
  const intensityScale: ScaleId = isWhite ? 'whiteIntensity' : 'redIntensity';
  const hueValue = clamp(p.appearance.hue + age * p.appearance.hueAgeRate + (f?.hueShift ?? 0), 0, 4);
  const intensityValue = clamp(p.appearance.intensity + age * p.appearance.intensityAgeRate, 0, 2);
  const tertiaryOpen = age >= p.aging.tertiaryFrom;

  const own = p.aromas
    .filter((a) => (a.fromAge === undefined || age >= a.fromAge) && (a.stage !== 'tertiary' || tertiaryOpen))
    .map((a): InstanceAroma => ({ descriptor: a.driedForm && tertiaryOpen ? a.driedForm : a.descriptor, prevalence: a.prevalence, stage: a.stage }));

  let tanninPos: number | null = p.structure.tannin ? ord('tannin', p.structure.tannin) : null;
  if (tanninPos !== null && p.aging.tanninSoftensAfter !== undefined && age > p.aging.tanninSoftensAfter) {
    tanninPos = Math.max(0, tanninPos - (p.aging.tanninSoftening ?? 2));
  }
  const [p0, p1] = p.aging.peak;
  const quality = qualityFromCues({ finishSec: p.structure.finishSec, aromas: own, faultName: f?.name });
  const readiness: Readiness = age < p0 - 3 ? 'needsAging' : age < p0 ? 'couldAge' : age <= p1 ? 'drinkNow' : 'tired';

  return {
    profileId: p.id, seed: opts.seed, answer: p.answer, style: p.style, color: p.color, glass: p.glass,
    list, vintage, ageYears: age,
    appearance: {
      hueValue, rimHueValue: clamp(hueValue + RIM_LEAD, 0, 4), intensityValue,
      huePos: roundToPosition(hueScale, hueValue), intensityPos: roundToPosition(intensityScale, intensityValue),
    },
    aromaIntensityPos: ord('aromaIntensity', p.aromaIntensity),
    aromas: applyFault(own, f, list),
    structure: {
      carbonation: p.structure.carbonation, drynessPos: ord('dryness', p.structure.dryness),
      acidityPos: ord('acidity', p.structure.acidity), tanninPos, bodyPos: ord('body', p.structure.body),
      alcoholPos: alcoholPositionFromAbv(abvTenths), abvTenths, residualSugarTenthsGPerL, finishSec: p.structure.finishSec,
    },
    healthy: f === null, faultId: f?.id ?? null, quality: quality.quality, qualityReason: quality.reason, readiness,
  };
}
