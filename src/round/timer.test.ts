import { remainingMs, shouldAutoSubmit, EXAM_MS } from './timer';
import { newRound } from './reducer';
const exam = newRound({ id: 'x', mode: 'exam', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: 1000 });
test('remaining time counts down from 6:00 and floors at 0', () => {
  expect(remainingMs(exam, 1000)).toBe(EXAM_MS);
  expect(remainingMs(exam, 61_000)).toBe(300_000);
  expect(remainingMs(exam, 10_000_000)).toBe(0);
});
test('a reload cannot extend the deadline', () => {
  const reloaded = JSON.parse(JSON.stringify(exam));
  expect(remainingMs(reloaded, 61_000)).toBe(300_000);
});
test('auto-submit exactly at the deadline, never in practice', () => {
  expect(shouldAutoSubmit(exam, 360_999)).toBe(false);
  expect(shouldAutoSubmit(exam, 361_000)).toBe(true);
  const practice = newRound({ id: 'p', mode: 'practice', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: 0 });
  expect(remainingMs(practice, 5)).toBeUndefined();
  expect(shouldAutoSubmit(practice, 1e12)).toBe(false);
});
