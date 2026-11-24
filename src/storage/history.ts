import type { EventLog } from '../debug/eventLog';
import { WINES } from '../data/wines';
import type { Mode } from '../round/types';
import type { Section } from '../scoring/types';
import type { KV } from './kv';
export const HISTORY_KEY = 'bt.history.v1';
export interface HistoryEntry {
  v: 1; id: string; wineId: string; mode: Mode; finishedAt: number; durationMs: number; submitReason: 'user' | 'timeout';
  autoPoints: number; bySection: Record<Section, { points: number; max: number }>; selfGraded: 0 | 1; firstAttempt: boolean;
}
const SECTIONS: Section[] = ['identity', 'visual', 'aromatic', 'aromas', 'structure', 'conclusion'];
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const validSections = (value: unknown): boolean => object(value) && SECTIONS.every((section) => {
  const score = value[section];
  return object(score) && Number.isFinite(score.points) && Number.isFinite(score.max)
    && Number(score.points) >= 0 && Number(score.max) >= Number(score.points);
});
const validEntry = (v: unknown): v is HistoryEntry => object(v) && v.v === 1
  && typeof v.id === 'string' && v.id.length > 0
  && typeof v.wineId === 'string' && WINES.some((wine) => wine.id === v.wineId)
  && (v.mode === 'practice' || v.mode === 'exam')
  && Number.isFinite(v.finishedAt) && Number.isFinite(v.durationMs) && Number(v.durationMs) >= 0
  && (v.submitReason === 'user' || v.submitReason === 'timeout')
  && Number.isFinite(v.autoPoints) && Number(v.autoPoints) >= 0 && Number(v.autoPoints) <= 24
  && (v.selfGraded === 0 || v.selfGraded === 1) && typeof v.firstAttempt === 'boolean'
  && validSections(v.bySection);
export function loadHistory(kv: KV, log: EventLog): HistoryEntry[] {
  const raw = kv.get(HISTORY_KEY);
  if (raw === null) return [];
  try {
    const xs = JSON.parse(raw);
    if (!Array.isArray(xs)) throw new Error('not an array');
    const valid = xs.filter(validEntry);
    if (valid.length !== xs.length) log.add('warn', 'history contained invalid entries; discarding them');
    return valid;
  } catch (err) { log.add('warn', 'history unreadable; treating as empty', String(err)); return []; }
}
export function appendHistory(kv: KV, log: EventLog, e: Omit<HistoryEntry, 'v' | 'firstAttempt'>): HistoryEntry {
  const all = loadHistory(kv, log);
  const full: HistoryEntry = { v: 1, ...e, firstAttempt: !all.some((h) => h.wineId === e.wineId) };
  kv.set(HISTORY_KEY, JSON.stringify([...all, full]));
  return full;
}
export const exportHistory = (kv: KV, log: EventLog) => JSON.stringify(loadHistory(kv, log), null, 2);
export const resetHistory = (kv: KV) => kv.remove(HISTORY_KEY);
export function setSelfGrade(kv: KV, log: EventLog, id: string, v: 0 | 1): void {
  const all = loadHistory(kv, log);
  const index = all.findIndex((e) => e.id === id);
  if (index < 0) return;
  all[index] = { ...all[index]!, selfGraded: v };
  kv.set(HISTORY_KEY, JSON.stringify(all));
}
