import { PERMISSION_WAIT_MS, startDeviceSensors, type DeviceWindow } from './device';
import { createBus } from './bus';
import { createEventLog } from '../debug/eventLog';
import type { SensorFrame } from './frame';

function fakeWin(opts: { secure?: boolean; permission?: 'granted' | 'denied' | 'throw' | 'pending' | 'deferred' | 'none'; orientation?: 'denied' | 'throw' | 'pending'; motion?: boolean; timeOrigin?: number } = {}) {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  let answer: (value: string) => void = () => {};
  const DeviceMotionEvent = opts.motion === false ? undefined : class {} as unknown as { requestPermission?: () => Promise<string> };
  if (DeviceMotionEvent && opts.permission && opts.permission !== 'none') {
    DeviceMotionEvent.requestPermission = opts.permission === 'throw' ? () => Promise.reject(new Error('x'))
      : opts.permission === 'pending' ? () => new Promise(() => {})
      : opts.permission === 'deferred' ? () => new Promise<string>((resolve) => { answer = resolve; })
      : () => Promise.resolve(opts.permission!);
  }
  const win = {
    isSecureContext: opts.secure ?? true, DeviceMotionEvent,
    DeviceOrientationEvent: opts.orientation ? { requestPermission: () => opts.orientation === 'throw' ? Promise.reject(new Error('orientation'))
      : opts.orientation === 'pending' ? new Promise<string>(() => {}) : Promise.resolve('denied') } : undefined,
    performance: { timeOrigin: opts.timeOrigin ?? 0 },
    addEventListener: (t: string, fn: (e: unknown) => void) => { (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(fn); },
    removeEventListener: (t: string, fn: (e: unknown) => void) => { listeners.get(t)?.delete(fn); },
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
  } as unknown as DeviceWindow;
  const emit = (e: unknown) => listeners.get('devicemotion')?.forEach((fn) => fn(e));
  return { win, emit, answer: (value: string) => answer(value), count: () => listeners.get('devicemotion')?.size ?? 0 };
}
const deps = (win: DeviceWindow) => ({ win, runtime: 'ios-safari' as const, bus: createBus(), log: createEventLog(), noDataTimeoutMs: 1000 });
const motion = { timeStamp: 10, accelerationIncludingGravity: { x: 0.5, y: 9.9, z: 0.2 }, acceleration: { x: 0.5, y: 0.1, z: 0.2 } };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('insecure context falls back to manual with a reason', async () => {
  expect(await startDeviceSensors(deps(fakeWin({ secure: false }).win))).toMatchObject({ mode: 'manual', reason: 'insecure' });
});
test('no DeviceMotionEvent falls back as unsupported', async () => {
  expect(await startDeviceSensors(deps(fakeWin({ motion: false }).win))).toMatchObject({ mode: 'manual', reason: 'unsupported' });
});
test('Review Focus 1: denied permission falls back with a message', async () => {
  const r = await startDeviceSensors(deps(fakeWin({ permission: 'denied' }).win));
  expect(r).toMatchObject({ mode: 'manual', reason: 'denied' });
  if (r.mode === 'manual') expect(r.message).toMatch(/denied/i);
});
test('a permission error falls back as error', async () => {
  expect(await startDeviceSensors(deps(fakeWin({ permission: 'throw' }).win))).toMatchObject({ mode: 'manual', reason: 'error' });
});
test('Review Focus 1: no frames within 1 s falls back and removes the listener', async () => {
  const f = fakeWin({ permission: 'granted' });
  const p = startDeviceSensors(deps(f.win));
  f.emit({ timeStamp: 1, accelerationIncludingGravity: { x: null, y: null, z: null }, acceleration: null }); // desktop-style null event
  await vi.advanceTimersByTimeAsync(1000);
  expect(await p).toMatchObject({ mode: 'manual', reason: 'noData' });
  expect(f.count()).toBe(0);
});
test('a permission prompt still open after 1 s does not fall back, and a late Allow starts sensor mode', async () => {
  const f = fakeWin({ permission: 'deferred' });
  let result: Awaited<ReturnType<typeof startDeviceSensors>> | undefined;
  void startDeviceSensors(deps(f.win)).then((value) => { result = value; });
  await vi.advanceTimersByTimeAsync(4000); // a person reads the iOS prompt before tapping Allow
  expect(result).toBeUndefined();
  f.answer('granted');
  await vi.advanceTimersByTimeAsync(0);
  expect(f.count()).toBe(1);
  f.emit(motion);
  await vi.advanceTimersByTimeAsync(0);
  expect(result).toMatchObject({ mode: 'sensor' });
});
test('after a late Allow, no frames within 1 s of listening still falls back as noData', async () => {
  const f = fakeWin({ permission: 'deferred' });
  const p = startDeviceSensors(deps(f.win));
  await vi.advanceTimersByTimeAsync(4000);
  f.answer('granted');
  await vi.advanceTimersByTimeAsync(999);
  expect(f.count()).toBe(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(await p).toMatchObject({ mode: 'manual', reason: 'noData' });
  expect(f.count()).toBe(0);
});
test('Review Focus 1: a permission request that never resolves falls back after the permission wait', async () => {
  const f = fakeWin({ permission: 'pending' });
  let result: Awaited<ReturnType<typeof startDeviceSensors>> | undefined;
  void startDeviceSensors(deps(f.win)).then((value) => { result = value; });
  await vi.advanceTimersByTimeAsync(PERMISSION_WAIT_MS - 1);
  expect(result).toBeUndefined();
  await vi.advanceTimersByTimeAsync(1);
  expect(result).toMatchObject({ mode: 'manual', reason: 'permissionTimeout' });
  expect(f.count()).toBe(0);
});
test('real frames start sensor mode and publish up = gravity-included minus user acceleration', async () => {
  const f = fakeWin({ permission: 'granted' });
  const d = deps(f.win);
  const got: SensorFrame[] = [];
  d.bus.subscribe((fr) => got.push(fr));
  const p = startDeviceSensors(d);
  for (let i = 0; i < 5; i++) await Promise.resolve(); // let both permission awaits settle so the listener is attached
  f.emit(motion);
  const r = await p;
  expect(r.mode).toBe('sensor');
  expect(got[0]).toMatchObject({ source: 'sensor', t: 10, up: { x: 0, y: 9.8, z: 0 }, accel: { x: 0.5, y: 0.1, z: 0.2 } });
  f.emit({ ...motion, timeStamp: 20 });
  expect(got).toHaveLength(2);
  if (r.mode === 'sensor') r.stop();
  expect(f.count()).toBe(0);
});
test('sensor event timestamps share the epoch clock used by manual frames', async () => {
  const f = fakeWin({ permission: 'granted', timeOrigin: 1_000_000 });
  const d = deps(f.win), got: SensorFrame[] = [];
  d.bus.subscribe((frame) => got.push(frame));
  const start = startDeviceSensors(d);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  f.emit(motion);
  const result = await start;
  expect(got[0]!.t).toBe(1_000_010);
  if (result.mode === 'sensor') result.stop();
});
test.each(['throw', 'pending'] as const)('orientation permission %s does not block motion sensing', async (orientation) => {
  const f = fakeWin({ permission: 'granted', orientation });
  const start = startDeviceSensors(deps(f.win));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(f.count()).toBe(1);
  f.emit(motion);
  const result = await start;
  expect(result.mode).toBe('sensor');
  if (result.mode === 'sensor') result.stop();
});
