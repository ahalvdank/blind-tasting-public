import { createAppStore } from './store';
import { memoryKV } from '../storage/kv';
import { saveRound } from '../storage/roundStore';
import { ROUND_KEY } from '../storage/roundStore';
import { newRound } from '../round/reducer';
import { createEventLog } from '../debug/eventLog';
import { synthSwirl, upFor } from '../sensors/synthetic';
import { TUTORIAL_SEED, TUTORIAL_WINE } from '../tutorial/steps';

const clock = () => { let t = 1_000_000; return { now: () => t, advance: (ms: number) => { t += ms; }, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) as unknown as number, clearTimeout: (id: number) => clearTimeout(id) }; };
const mk = (kv = memoryKV(), c = clock(), params = { manual: true, debug: false, wine: 'sancerre', seed: 7 }) =>
  ({ s: createAppStore({ kv, log: createEventLog(), win: window as never, params, clock: c }), c, kv });

test('manual start goes straight to the round with the chosen wine and seed', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  expect(s.getSnapshot()).toMatchObject({ screen: 'round', round: { wineId: 'sancerre', seed: 7, mode: 'practice' } });
});
describe('fault override', () => {
  const withFault = (fault: string | null) => mk(memoryKV(), clock(), { manual: true, debug: false, wine: 'sancerre', seed: 7, fault } as never);
  test('a link can force a fault the wine allows', async () => {
    const { s } = withFault('cork-taint');
    await s.startFromTap('practice');
    expect(s.getSnapshot().round).toMatchObject({ fault: 'cork-taint' });
    expect(s.instance()).toMatchObject({ healthy: false, faultId: 'cork-taint' });
    s.dispose();
  });
  test('a link can force a healthy wine', async () => {
    const { s } = withFault(null);
    await s.startFromTap('practice');
    expect(s.instance()).toMatchObject({ healthy: true, faultId: null });
    s.dispose();
  });
  test('the submitted round is scored against its fault', async () => {
    const { s } = withFault('cork-taint');
    await s.startFromTap('practice');
    s.dispatch({ type: 'answer', patch: { healthy: false } });
    s.submit('user');
    expect(s.getSnapshot().report!.lines.find((l) => l.line === 'healthy')).toMatchObject({ points: 1, truth: 'No (cork taint)' });
    s.dispose();
  });
  test('a forced fault the drawn wine cannot carry is ignored with a warning, not a crash', async () => {
    const { s } = withFault('brett');
    await s.startFromTap('practice');
    expect(s.getSnapshot().round?.fault).toBeUndefined();
    expect(s.log.entries().some((e) => e.kind === 'warn' && /brett/.test(e.msg))).toBe(true);
    s.dispose();
  });
});

test('bus frames become reveals only while the glass is shown', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  for (const f of synthSwirl()) s.bus.publish(f);
  expect(s.getSnapshot().round!.swirls).toBe(1);
  s.dispatch({ type: 'view', view: 'sheet' });
  for (const f of synthSwirl({ t0: 10_000 })) s.bus.publish(f);
  expect(s.getSnapshot().round!.swirls).toBe(1);
});
test('sensor frames cannot override an active manual tilt pose', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  s.bus.publish({ t: 1_000_033, source: 'manual', up: upFor(0.4, 0), accel: { x: 0, y: 0, z: 0 } });
  const roll = s.live().rollRad;
  s.bus.publish({ t: 1_000_050, source: 'sensor', up: upFor(0, 0), accel: { x: 0, y: 0, z: 0 } });
  expect(s.live().rollRad).toBeCloseTo(roll, 6);
  s.dispose();
});
test('a manual swirl remains detectable while device frames arrive', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  for (const frame of synthSwirl({ t0: 1_000_000, source: 'manual' })) {
    s.bus.publish(frame);
    s.bus.publish({ t: frame.t + 1, source: 'sensor', up: upFor(0, 0), accel: { x: 0, y: 0, z: 0 } });
  }
  expect(s.getSnapshot().round?.swirls).toBe(1);
  expect(s.getSnapshot().round?.reveals[0]?.source).toBe('manual');
  s.dispose();
});
test('a saved exam round past its deadline auto-submits on load', () => {
  const kv = memoryKV();
  saveRound(kv, newRound({ id: 'old', mode: 'exam', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: 0 }));
  const { s } = mk(kv); // clock is at 1_000_000 ms, past the 360_000 deadline
  expect(s.getSnapshot()).toMatchObject({ screen: 'results', round: { submitReason: 'timeout' } });
});
test('an expired exam with an unknown aroma answer is discarded without crashing', () => {
  const kv = memoryKV(), log = createEventLog();
  const old = newRound({ id: 'old', mode: 'exam', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: 0 });
  kv.set(ROUND_KEY, JSON.stringify({ ...old, answers: { ...old.answers, aromas: ['unknown-id'] } }));
  const s = createAppStore({ kv, log, win: window as never,
    params: { manual: true, debug: false }, clock: clock() });
  expect(s.getSnapshot().screen).toBe('home');
  expect(log.entries().some((entry) => entry.kind === 'warn')).toBe(true);
  expect(kv.get(ROUND_KEY)).toBeNull();
  s.dispose();
});
test('a saved round within its deadline waits on Home to be resumed', () => {
  const kv = memoryKV();
  saveRound(kv, newRound({ id: 'r', mode: 'exam', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: 900_000 }));
  expect(mk(kv).s.getSnapshot()).toMatchObject({ screen: 'home', round: { id: 'r', phase: 'tasting' } });
});

describe('resuming, restarting and ending a round', () => {
  const saved = (kv = memoryKV()) => {
    const round = newRound({ id: 'r', mode: 'practice', wineId: 'sancerre', seed: 7, nowYear: 2026, startedAt: 900_000 });
    saveRound(kv, { ...round, swirls: 2 });
    return kv;
  };

  test('Resume continues the same round from a tap', async () => {
    const { s } = mk(saved());
    await s.resumeFromTap();
    expect(s.getSnapshot()).toMatchObject({ screen: 'round', round: { id: 'r', swirls: 2 } });
    s.dispose();
  });

  test('gestures do not count while a resumable round waits on Home', () => {
    const { s } = mk(saved());
    for (const f of synthSwirl()) s.bus.publish(f);
    expect(s.getSnapshot().round?.swirls).toBe(2);
    s.dispose();
  });

  test('a new round from Home replaces the saved one', async () => {
    const kv = saved();
    const { s } = mk(kv);
    s.discardRound();
    expect(s.getSnapshot()).toMatchObject({ screen: 'home', round: null });
    expect(kv.get(ROUND_KEY)).toBeNull();
    await s.startFromTap('practice');
    expect(s.getSnapshot().round?.id).not.toBe('r');
    s.dispose();
  });

  test('ending a round discards it without scoring and returns Home', async () => {
    const kv = memoryKV();
    const { s } = mk(kv);
    await s.startFromTap('practice');
    const before = s.historyCount();
    s.endRound();
    expect(s.getSnapshot()).toMatchObject({ screen: 'home', round: null, report: null });
    expect(kv.get(ROUND_KEY)).toBeNull();
    expect(s.historyCount()).toBe(before);
    s.dispose();
  });

  test('visiting Photo credits from Home keeps the resumable round', () => {
    const { s } = mk(saved());
    s.openCredits();
    s.goHome();
    expect(s.getSnapshot()).toMatchObject({ screen: 'home', round: { id: 'r' } });
    s.dispose();
  });

  test('an exam deadline that passes while waiting on Home still auto-submits', () => {
    vi.useFakeTimers();
    try {
      const kv = memoryKV(), c = clock();
      saveRound(kv, newRound({ id: 'e', mode: 'exam', wineId: 'sancerre', seed: 1, nowYear: 2026, startedAt: c.now() - 359_000 }));
      const { s } = mk(kv, c);
      expect(s.getSnapshot().screen).toBe('home');
      c.advance(2_000);
      vi.advanceTimersByTime(1_000);
      expect(s.getSnapshot()).toMatchObject({ screen: 'results', round: { submitReason: 'timeout' } });
      s.dispose();
    } finally { vi.useRealTimers(); }
  });
});
test('submit scores, writes history, and clears the saved round', async () => {
  const { s, kv } = mk();
  await s.startFromTap('practice');
  s.submit('user');
  const snap = s.getSnapshot();
  expect(snap.screen).toBe('results');
  expect(snap.report!.autoMax).toBe(24);
  expect(kv.get('bt.round.v1')).toBeNull();
  expect(JSON.parse(kv.get('bt.history.v1')!)).toHaveLength(1);
});
test('tick auto-submits an exam at the deadline', async () => {
  const { s, c } = mk();
  await s.startFromTap('exam');
  c.advance(360_000);
  s.tick(c.now());
  expect(s.getSnapshot()).toMatchObject({ screen: 'results', round: { submitReason: 'timeout' } });
});
test('a partly filled exam auto-submits with unanswered lines at zero', async () => {
  const { s, c } = mk();
  await s.startFromTap('exam');
  s.dispatch({ type: 'answer', patch: { healthy: true } });
  c.advance(360_000);
  s.tick(c.now());
  const report = s.getSnapshot().report!;
  expect(s.getSnapshot().round?.submitReason).toBe('timeout');
  expect(report.lines.find((line) => line.line === 'wine')).toMatchObject({ points: 0, why: 'No answer' });
  expect(report.lines.find((line) => line.line === 'healthy')?.points).toBe(1);
  expect(report.autoPoints).toBe(1);
  s.dispose();
});
test('an empty comments field cannot earn the self-graded point', async () => {
  const { s, kv } = mk();
  await s.startFromTap('practice');
  s.submit('user');
  s.setSelfGrade(1);
  expect(s.getSnapshot().report?.selfGraded.points).toBe(0);
  expect(JSON.parse(kv.get('bt.history.v1')!)[0].selfGraded).toBe(0);
});
test('sensor start uses the detected device runtime and requests permission synchronously', async () => {
  let permissionCalls = 0;
  let motionListener: ((event: unknown) => void) | undefined;
  const win = {
    isSecureContext: true,
    DeviceMotionEvent: { requestPermission: () => { permissionCalls++; return Promise.resolve('granted'); } },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false }),
    addEventListener: (_type: string, fn: (event: unknown) => void) => { motionListener = fn; },
    removeEventListener: () => {},
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
  } as never;
  const s = createAppStore({ kv: memoryKV(), log: createEventLog(), win, params: { manual: false, debug: false, wine: 'sancerre' }, clock: clock() });
  const starting = s.startFromTap('practice');
  expect(permissionCalls).toBe(1);
  for (let i = 0; i < 5 && !motionListener; i++) await Promise.resolve();
  motionListener!({ timeStamp: 1, accelerationIncludingGravity: { x: 0, y: 9.81, z: 0 }, acceleration: { x: 0, y: 0, z: 0 } });
  await starting;
  expect(s.getSnapshot().sensor).toMatchObject({ mode: 'sensor', runtime: 'android' });
  s.dispose();
});
test('two Start taps while permission is pending create one sensor session', async () => {
  let grant!: (value: string) => void;
  let calls = 0, listeners = 0;
  let motionListener: ((event: unknown) => void) | undefined;
  const win = {
    isSecureContext: true,
    DeviceMotionEvent: { requestPermission: () => { calls++; return new Promise<string>((resolve) => { grant = resolve; }); } },
    navigator: { userAgent: 'iPhone', maxTouchPoints: 5 }, matchMedia: () => ({ matches: false }),
    addEventListener: (_type: string, fn: (event: unknown) => void) => { listeners++; motionListener = fn; },
    removeEventListener: () => {},
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
  } as never;
  const s = createAppStore({ kv: memoryKV(), log: createEventLog(), win,
    params: { manual: false, debug: false, wine: 'sancerre' }, clock: clock() });
  const first = s.startFromTap('practice');
  const second = s.startFromTap('practice');
  expect(calls).toBe(1);
  grant('granted');
  for (let i = 0; i < 5 && !motionListener; i++) await Promise.resolve();
  motionListener!({ timeStamp: 1, accelerationIncludingGravity: { x: 0, y: 9.81, z: 0 }, acceleration: { x: 0, y: 0, z: 0 } });
  await Promise.all([first, second]);
  expect(listeners).toBe(1);
  expect(s.getSnapshot().screen).toBe('calibrate');
  s.dispose();
});
test('detected gestures include sensor values and provenance in the event log', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  for (const frame of synthSwirl({ source: 'manual' })) s.bus.publish(frame);
  const gesture = s.log.entries().find((entry) => entry.kind === 'gesture');
  expect(gesture?.data).toMatchObject({ source: 'manual', turns: expect.any(Number), rollRad: expect.any(Number),
    pitchRad: expect.any(Number), detector: expect.objectContaining({ turns: expect.any(Number) }) });
  s.dispose();
});
test('a synthetic replay enters through the detector pipeline with replay provenance', async () => {
  vi.useFakeTimers();
  try {
    const realtimeClock = { now: () => Date.now(), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) as unknown as number,
      clearTimeout: (id: number) => clearTimeout(id) };
    const s = createAppStore({ kv: memoryKV(), log: createEventLog(), win: window as never,
      params: { manual: true, debug: false, wine: 'sancerre', seed: 7, replay: 'synthetic-swirl' }, clock: realtimeClock });
    await s.startFromTap('practice');
    await vi.advanceTimersByTimeAsync(3000);
    expect(s.getSnapshot().round?.swirls).toBe(1);
    expect(s.getSnapshot().round?.reveals[0]?.source).toBe('replay');
    s.dispose();
  } finally { vi.useRealTimers(); }
});
test('the cue check screen returns to the active round', async () => {
  const { s } = mk();
  await s.startFromTap('practice');
  s.openCue();
  expect(s.getSnapshot().screen).toBe('cue');
  s.closeCue();
  expect(s.getSnapshot().screen).toBe('round');
  s.dispose();
});

describe('tutorial', () => {
  test('starts a practice round on the teaching wine, whatever the link asked for', async () => {
    const { s } = mk(memoryKV(), clock(), { manual: true, debug: false, wine: 'sancerre', seed: 7, mode: 'exam' } as never);
    expect(s.tutorialDone()).toBe(false);
    await s.startTutorialFromTap();
    expect(s.getSnapshot()).toMatchObject({ screen: 'round', tutorial: true, round: { wineId: TUTORIAL_WINE, seed: TUTORIAL_SEED, mode: 'practice', fault: null } });
    expect(s.instance()?.healthy).toBe(true); // the teaching wine is never faulted
    s.dispose();
  });

  test('finishing is remembered on the device, and the round carries on', async () => {
    const kv = memoryKV();
    const { s } = mk(kv);
    await s.startTutorialFromTap();
    s.finishTutorial();
    expect(s.getSnapshot()).toMatchObject({ screen: 'round', tutorial: false });
    expect(s.tutorialDone()).toBe(true);
    s.dispose();
    expect(mk(kv).s.tutorialDone()).toBe(true);
  });

  test('ending the round mid-tutorial leaves it not done', async () => {
    const { s } = mk();
    await s.startTutorialFromTap();
    s.endRound();
    expect(s.getSnapshot().tutorial).toBeFalsy();
    expect(s.tutorialDone()).toBe(false);
    s.dispose();
  });
});
