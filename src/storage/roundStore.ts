import type { EventLog } from '../debug/eventLog';
import { ANSWERS } from '../data/answers';
import { TAXONOMY } from '../data/taxonomy';
import { faultsFor } from '../data/faults';
import { WINES } from '../data/wines';
import { newRound } from '../round/reducer';
import { EXAM_MS } from '../round/timer';
import type { RoundState } from '../round/types';
import { positionCount, type ScaleId } from '../scoring/scales';
import type { KV } from './kv';
export const ROUND_KEY = 'bt.round.v1';
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isInteger = (x: unknown): x is number => Number.isSafeInteger(x);
const optional = (x: unknown, valid: (value: unknown) => boolean) => x === undefined || valid(x);
const oneOf = (x: unknown, values: readonly unknown[]) => values.includes(x);
const ids = (values: { id: string }[]) => new Set(values.map((value) => value.id));
const wineIds = ids(ANSWERS.wines), countryIds = ids(ANSWERS.countries), regionIds = ids(ANSWERS.regions);
const validId = (x: unknown, known: Set<string>) => typeof x === 'string' && known.has(x);
const validRange = (x: unknown, span: number) => isObject(x) && isInteger(x.lo) && isInteger(x.hi)
  && x.lo <= x.hi && x.hi - x.lo <= span;
const validPosition = (x: unknown, scale: ScaleId) => isInteger(x) && x >= 0 && x < positionCount(scale);

function validAnswers(x: unknown, list: 'white' | 'red'): boolean {
  if (!isObject(x) || !Array.isArray(x.aromas) || x.aromas.length > 10 || typeof x.comments !== 'string') return false;
  const allowedAromas = new Set(TAXONOMY.descriptors.filter((d) => d.placements.some((p) => p.list === list)).map((d) => d.id));
  if (!x.aromas.every((id) => validId(id, allowedAromas)) || new Set(x.aromas).size !== x.aromas.length) return false;
  return optional(x.wine, (v) => validId(v, wineIds))
    && optional(x.country, (v) => validId(v, countryIds))
    && optional(x.region, (v) => validId(v, regionIds))
    && optional(x.vintage, (v) => v === 'NV' || validRange(v, 2))
    && optional(x.abv, (v) => validRange(v, 5))
    && optional(x.intensityPos, (v) => validPosition(v, list === 'white' ? 'whiteIntensity' : 'redIntensity'))
    && optional(x.huePos, (v) => validPosition(v, list === 'white' ? 'whiteHue' : 'redHue'))
    && optional(x.healthy, (v) => typeof v === 'boolean')
    && optional(x.aromaIntensityPos, (v) => validPosition(v, 'aromaIntensity'))
    && optional(x.carbonation, (v) => oneOf(v, ['NA', 'flat', 'spritzy', 'lively']))
    && optional(x.drynessPos, (v) => validPosition(v, 'dryness'))
    && optional(x.acidityPos, (v) => validPosition(v, 'acidity'))
    && optional(x.tanninPos, (v) => v === 'NA' || validPosition(v, 'tannin'))
    && optional(x.bodyPos, (v) => validPosition(v, 'body'))
    && optional(x.alcoholPos, (v) => validPosition(v, 'alcohol'))
    && optional(x.quality, (v) => oneOf(v, ['poor', 'good', 'outstanding']))
    && optional(x.readiness, (v) => oneOf(v, ['drinkNow', 'couldAge', 'needsAging', 'tired']))
    && optional(x.commentsSelfGrade, (v) => typeof v === 'boolean');
}

function isRoundState(x: unknown): x is RoundState {
  const r = x as RoundState;
  if (!isObject(r)) return false;
  const wine = WINES.find((w) => w.id === r.wineId);
  if (!wine) return false;
  const list = wine.color === 'white' ? 'white' : 'red';
  if (!(r.v === 1 && typeof r.id === 'string' && r.id.length > 0 && isInteger(r.seed) && r.seed >= 0 && r.seed <= 0xffffffff
    && isInteger(r.nowYear) && (r.mode === 'practice' || r.mode === 'exam')
    && optional(r.fault, (v) => v === null || faultsFor(wine).some((f) => f.id === v))
    && (r.view === 'glass' || r.view === 'sheet') && Number.isFinite(r.startedAt)
    && (r.mode === 'practice' ? r.deadline === undefined : Number.isFinite(r.deadline) && r.deadline === r.startedAt + EXAM_MS)
    && isInteger(r.swirls) && r.swirls >= 0 && isInteger(r.sniffs) && r.sniffs >= 0 && isInteger(r.sips) && r.sips >= 0
    && r.phase === 'tasting' && Array.isArray(r.aromas) && validAnswers(r.answers, list)
    && Array.isArray(r.reveals) && r.reveals.every((entry) => isObject(entry) && Number.isFinite(entry.t)
      && oneOf(entry.kind, ['swirl', 'sniff', 'sip']) && oneOf(entry.source, ['sensor', 'manual', 'replay'])))) return false;
  const expected = newRound({ id: r.id, mode: r.mode, wineId: r.wineId, seed: r.seed, nowYear: r.nowYear, startedAt: r.startedAt, fault: r.fault }).aromas;
  return r.aromas.length === expected.length && r.aromas.every((a, i) => {
    const base = expected[i]!;
    return isObject(a) && a.descriptor === base.descriptor && a.stage === base.stage && a.prevalence === base.prevalence
      && a.threshold === base.threshold && a.genericCap === base.genericCap && isInteger(a.wait) && a.wait >= 0 && a.wait <= base.wait
      && isInteger(a.step) && a.step >= 0 && a.step <= 3;
  });
}
export const saveRound = (kv: KV, s: RoundState) => kv.set(ROUND_KEY, JSON.stringify(s));
export const clearRound = (kv: KV) => kv.remove(ROUND_KEY);
export function loadRound(kv: KV, log: EventLog): RoundState | null {
  const raw = kv.get(ROUND_KEY);
  if (raw === null) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch (err) { log.add('warn', 'discarding unparseable saved round', String(err)); kv.remove(ROUND_KEY); return null; }
  if (!isRoundState(parsed)) { log.add('warn', 'discarding saved round with an unknown shape or schema'); kv.remove(ROUND_KEY); return null; }
  return parsed;
}
