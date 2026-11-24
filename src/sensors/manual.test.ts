import { createPlayer, createManualPose, MANUAL_TRACES } from './manual';
import { createBus } from './bus';
import type { SensorFrame } from './frame';
const clock = { now: () => Date.now(), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) as unknown as number, clearTimeout: (id: number) => clearTimeout(id) };
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
test('the player publishes every frame, in order, re-timed to now', async () => {
  const bus = createBus(); const got: SensorFrame[] = []; bus.subscribe((f) => got.push(f));
  const frames = MANUAL_TRACES.nose();
  const start = Date.now();
  const done = createPlayer(bus, clock).play(frames);
  await vi.runAllTimersAsync(); await done;
  expect(got).toHaveLength(frames.length);
  expect(got[0]!.t).toBeGreaterThanOrEqual(start);
  expect(got.every((f) => f.source === 'manual')).toBe(true);
});
test('the pose loop publishes the slider pose, and pauses while a trace plays', async () => {
  const bus = createBus(); const got: SensorFrame[] = []; bus.subscribe((f) => got.push(f));
  const player = createPlayer(bus, clock);
  const pose = createManualPose(bus, clock, player, 30);
  pose.set({ rollRad: 0.4 }); pose.start();
  await vi.advanceTimersByTimeAsync(100);
  expect(got.length).toBeGreaterThanOrEqual(3);
  expect(got[got.length - 1]!.up.x).toBeCloseTo(-Math.sin(0.4) * 9.81, 6);
  pose.stop();
});
