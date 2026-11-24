import { createEventLog } from '../../debug/eventLog';
import { upFor } from '../../sensors/synthetic';
import type { DeviceWindow } from '../../sensors/device';
import { createProofInput } from './proofInput';

function fakeDevice(secure = true) {
  const listeners = new Set<(event: unknown) => void>();
  let permissionCalls = 0;
  const win = {
    isSecureContext: secure,
    DeviceMotionEvent: { requestPermission: () => { permissionCalls++; return Promise.resolve('granted'); } },
    DeviceOrientationEvent: { requestPermission: () => Promise.resolve('granted') },
    navigator: { userAgent: 'iPhone', maxTouchPoints: 5 },
    matchMedia: () => ({ matches: false }),
    performance: { timeOrigin: 0 },
    addEventListener: (_type: string, listener: (event: unknown) => void) => { listeners.add(listener); },
    removeEventListener: (_type: string, listener: (event: unknown) => void) => { listeners.delete(listener); },
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
  } as unknown as DeviceWindow & Window;
  return {
    win,
    permissionCalls: () => permissionCalls,
    listenerCount: () => listeners.size,
    motion(degrees: number, timeStamp: number) {
      const up = upFor(degrees * Math.PI / 180, 0);
      for (const listener of listeners) listener({ timeStamp, accelerationIncludingGravity: up, acceleration: { x: 0, y: 0, z: 0 } });
    },
  };
}

const clock = { now: () => Date.now(), setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
  clearTimeout: (id: number) => clearTimeout(id) };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('manual proof tilt is processed by the gesture engine', () => {
  const input = createProofInput({ win: fakeDevice().win, clock, log: createEventLog() });
  input.setManualTilt(30);
  expect(input.getLive().rollRad).toBeCloseTo(Math.PI / 6, 2);
  input.releaseManualTilt();
  expect(input.status().mode).toBe('manual');
  input.dispose();
});

test('motion permission starts synchronously in the enable tap and calibrates before ready', async () => {
  const device = fakeDevice();
  const statuses: string[] = [];
  const log = createEventLog();
  const input = createProofInput({ win: device.win, clock, log, onStatus: (status) => statuses.push(status.mode) });
  const started = input.enableMotion();
  expect(device.permissionCalls()).toBe(1);
  expect(input.status().mode).toBe('requesting');
  await Promise.resolve();
  device.motion(0, 1);
  await started;
  expect(input.status().mode).toBe('calibrating');
  for (let ms = 100; ms <= 1900; ms += 100) {
    await vi.advanceTimersByTimeAsync(100);
    device.motion(0, ms);
  }
  await vi.advanceTimersByTimeAsync(100);
  expect(input.status().mode).toBe('sensor');
  device.motion(30, 2100);
  expect(input.getLive().rollRad).toBeCloseTo(Math.PI / 6, 1);
  expect(statuses).toEqual(['requesting', 'calibrating', 'sensor']);
  expect(log.entries().some((entry) => entry.kind === 'calibration' && entry.msg === 'ready')).toBe(true);
  input.dispose();
  expect(device.listenerCount()).toBe(0);
});

test('manual tilt temporarily has priority over sensor frames, then releases it', async () => {
  const device = fakeDevice();
  const input = createProofInput({ win: device.win, clock, log: createEventLog() });
  const started = input.enableMotion();
  await Promise.resolve();
  device.motion(0, 1);
  await started;
  for (let ms = 100; ms <= 1900; ms += 100) {
    await vi.advanceTimersByTimeAsync(100);
    device.motion(0, ms);
  }
  await vi.advanceTimersByTimeAsync(100);
  input.setManualTilt(20);
  const manualRoll = input.getLive().rollRad;
  device.motion(-30, 2050);
  expect(input.getLive().rollRad).toBeCloseTo(manualRoll);
  input.releaseManualTilt();
  device.motion(-30, 2100);
  expect(input.getLive().rollRad).toBeLessThan(-0.4);
  input.dispose();
});

test('insecure page gives a manual fallback and remains usable', async () => {
  const device = fakeDevice(false);
  const input = createProofInput({ win: device.win, clock, log: createEventLog() });
  await input.enableMotion();
  expect(device.permissionCalls()).toBe(0);
  expect(input.status()).toMatchObject({ mode: 'manual', reason: 'insecure' });
  input.setManualTilt(-15);
  await vi.advanceTimersByTimeAsync(250);
  expect(input.getLive().rollRad).toBeLessThan(-0.2);
  input.dispose();
});

test('disposing while motion permission is pending prevents later attachment', async () => {
  const device = fakeDevice();
  const input = createProofInput({ win: device.win, clock, log: createEventLog() });
  const started = input.enableMotion();
  input.dispose();
  await vi.advanceTimersByTimeAsync(1000);
  await started;
  expect(device.listenerCount()).toBe(0);
});
