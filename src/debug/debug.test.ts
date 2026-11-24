import { createRecorder, exportFile } from './recorder';
import { loadTrace, replayTrace } from './replay';
import { cueTrials, cueSummary } from './cueCheck';
import { createBus } from '../sensors/bus';
import { createPlayer } from '../sensors/manual';
import { synthStill } from '../sensors/synthetic';
import type { SensorFrame } from '../sensors/frame';
import { positionCount } from '../scoring/scales';

test('recorder keeps frames between start and stop, with labeled segments', () => {
  const bus = createBus(); let t = 0;
  const r = createRecorder(bus, { runtime: 'ios-safari', userAgent: 'x' }, () => t);
  expect(r.stop()).toBeNull();
  r.start(); r.mark('swirl');
  for (const f of synthStill(100)) bus.publish(f);
  t = 50; r.mark('nose');
  const trace = r.stop()!;
  expect(trace.frames).toHaveLength(6);
  expect(trace.segments).toEqual([{ label: 'swirl', fromT: 0, toT: 50 }, { label: 'nose', fromT: 50, toT: 50 }]);
  for (const f of synthStill(100)) bus.publish(f);
  expect(trace.frames).toHaveLength(6);
});
test('recorder caps frames', () => {
  const bus = createBus();
  const r = createRecorder(bus, { runtime: 'desktop', userAgent: 'x' }, () => 0, 10);
  r.start(); for (const f of synthStill(1000)) bus.publish(f);
  expect(r.stop()!.frames).toHaveLength(10);
});
test('export prefers the share sheet, else downloads', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  const nav = { canShare: () => true, share } as unknown as Navigator;
  expect(await exportFile('t.json', '{}', { nav, doc: document, url: URL })).toBe('shared');
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
  expect(await exportFile('t.json', '{}', { nav: {} as Navigator, doc: document, url: URL })).toBe('downloaded');
  expect(click).toHaveBeenCalled();
});
test('synthetic replays publish with source replay', async () => {
  vi.useFakeTimers();
  const bus = createBus(); const got: SensorFrame[] = []; bus.subscribe((f) => got.push(f));
  const clock = { now: () => Date.now(), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) as unknown as number, clearTimeout: (id: number) => clearTimeout(id) };
  const trace = await loadTrace('synthetic-swirl', fetch);
  const p = replayTrace(trace, createPlayer(bus, clock));
  await vi.runAllTimersAsync(); await p;
  expect(got.length).toBe(trace.frames.length);
  expect(got.every((f) => f.source === 'replay')).toBe(true);
  vi.useRealTimers();
});
test('a fixture file with the wrong schema is rejected', async () => {
  const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ v: 9 }) }) as unknown as typeof fetch;
  await expect(loadTrace('device-1', fetchFn)).rejects.toThrow(/schema/);
});
test('cue trials use adjacent in-range positions, balanced A/B', () => {
  for (const line of ['whiteHue', 'redIntensity', 'acidity'] as const) {
    const ts = cueTrials(line, 12, 5);
    expect(ts).toHaveLength(12);
    for (const t of ts) {
      expect(t.higherPos - t.lowerPos).toBe(1);
      expect(t.lowerPos).toBeGreaterThanOrEqual(0);
      expect(t.higherPos).toBeLessThan(positionCount(line));
    }
    expect(ts.filter((t) => t.higherSide === 'A')).toHaveLength(6);
  }
});
test('cue summary flags lines below 80% for collapse', () => {
  const ts = cueTrials('tannin', 10, 1);
  const results = ts.map((trial, i) => ({ trial, picked: (i < 7 ? trial.higherSide : trial.higherSide === 'A' ? 'B' : 'A') as 'A' | 'B' }));
  expect(cueSummary(results).tannin).toEqual({ n: 10, correct: 7, accuracy: 0.7, verdict: 'collapse' });
});
