import { localKV, memoryKV } from './kv';
import { saveRound, loadRound, ROUND_KEY } from './roundStore';
import { appendHistory, loadHistory, exportHistory, resetHistory, HISTORY_KEY } from './history';
import { newRound } from '../round/reducer';
import { createEventLog } from '../debug/eventLog';

const round = newRound({ id: 'r', mode: 'exam', wineId: 'sancerre', seed: 2, nowYear: 2026, startedAt: 5 });
const entry = (wineId: string) => ({ id: `h-${wineId}-${Math.random()}`, wineId, mode: 'practice' as const, finishedAt: 1, durationMs: 1,
  submitReason: 'user' as const, autoPoints: 12, bySection: Object.fromEntries(
    ['identity', 'visual', 'aromatic', 'aromas', 'structure', 'conclusion'].map((section) => [section, { points: 0, max: 1 }])) as never,
  selfGraded: 0 as const });

test('a saved round loads back identical', () => {
  const kv = memoryKV(); saveRound(kv, round);
  expect(loadRound(kv, createEventLog())).toEqual(round);
});
test('a round with a forced fault, or forced healthy, loads back identical', () => {
  for (const fault of ['cork-taint', null]) {
    const forced = newRound({ id: 'f', mode: 'practice', wineId: 'sancerre', seed: 2, nowYear: 2026, startedAt: 5, fault });
    const kv = memoryKV(); saveRound(kv, forced);
    expect(loadRound(kv, createEventLog())).toEqual(forced);
  }
});
test.each([
  ['unparseable', '{not json'],
  ['unknown fault', JSON.stringify({ ...round, fault: 'corked' })],
  ['fault the wine cannot carry', JSON.stringify({ ...round, fault: 'brett' })],
  ['fault aromas that do not match the forced fault', JSON.stringify({ ...round, fault: 'cork-taint' })],
  ['old schema', JSON.stringify({ ...round, v: 0 })],
  ['unknown wine', JSON.stringify({ ...round, wineId: 'deleted-wine' })],
  ['wrong shape', JSON.stringify({ v: 1 })],
  ['exam without deadline', JSON.stringify({ ...round, deadline: undefined })],
  ['practice with an exam deadline', JSON.stringify({ ...newRound({ id: 'practice', mode: 'practice', wineId: 'sancerre', seed: 2, nowYear: 2026, startedAt: 5 }), deadline: 0 })],
  ['invalid answers', JSON.stringify({ ...round, answers: { aromas: [], comments: null } })],
  ['unknown aroma answer', JSON.stringify({ ...round, answers: { ...round.answers, aromas: ['unknown-id'] } })],
  ['unknown wine answer', JSON.stringify({ ...round, answers: { ...round.answers, wine: 'unknown-id' } })],
  ['invalid scale answer', JSON.stringify({ ...round, answers: { ...round.answers, huePos: 999 } })],
  ['unknown reveal descriptor', JSON.stringify({ ...round, aromas: [{ ...round.aromas[0], descriptor: 'unknown-id' }] })],
])('Review Focus 4: %s round is discarded with a warning', (_name, raw) => {
  const kv = memoryKV(); kv.set(ROUND_KEY, raw);
  const log = createEventLog();
  expect(loadRound(kv, log)).toBeNull();
  expect(kv.get(ROUND_KEY)).toBeNull();
  expect(log.entries().some((e) => e.kind === 'warn')).toBe(true);
});
test('local storage failures are logged and do not crash the round', () => {
  const storage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); },
  } as unknown as Storage;
  const log = createEventLog();
  const kv = localKV(storage, log);
  expect(kv.get('x')).toBeNull();
  expect(() => { kv.set('x', '1'); kv.remove('x'); }).not.toThrow();
  expect(log.entries().filter((e) => e.kind === 'warn')).toHaveLength(3);
});
test('firstAttempt is per wine', () => {
  const kv = memoryKV(), log = createEventLog();
  expect(appendHistory(kv, log, entry('sancerre')).firstAttempt).toBe(true);
  expect(appendHistory(kv, log, entry('sancerre')).firstAttempt).toBe(false);
  expect(appendHistory(kv, log, entry('tawny-10')).firstAttempt).toBe(true);
});
test('corrupt history reads as empty, with a warning', () => {
  const kv = memoryKV(); kv.set(HISTORY_KEY, 'garbage');
  const log = createEventLog();
  expect(loadHistory(kv, log)).toEqual([]);
  expect(log.entries()[0]!.kind).toBe('warn');
});
test('a history row missing required fields is discarded with a warning', () => {
  const kv = memoryKV(); kv.set(HISTORY_KEY, '[{"v":1}]');
  const log = createEventLog();
  expect(loadHistory(kv, log)).toEqual([]);
  expect(log.entries().some((e) => e.kind === 'warn')).toBe(true);
});
test('export is JSON; reset empties', () => {
  const kv = memoryKV(), log = createEventLog();
  appendHistory(kv, log, entry('sancerre'));
  expect(JSON.parse(exportHistory(kv, log))).toHaveLength(1);
  resetHistory(kv);
  expect(loadHistory(kv, log)).toEqual([]);
});
