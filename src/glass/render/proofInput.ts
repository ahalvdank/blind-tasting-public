import type { EventLog } from '../../debug/eventLog';
import { calibrate } from '../../gestures/calibration';
import { createGestureEngine, type EngineLive } from '../../gestures/engine';
import { createBus } from '../../sensors/bus';
import { startDeviceSensors, type DeviceWindow, type ManualReason, type StartResult } from '../../sensors/device';
import type { SensorFrame } from '../../sensors/frame';
import { createManualPose, createPlayer, type Clock } from '../../sensors/manual';
import { currentRuntimeEnv, detectRuntime } from '../../sensors/runtime';

export type ProofInputStatus =
  | { mode: 'manual'; message: string; reason?: ManualReason }
  | { mode: 'requesting' | 'calibrating' | 'sensor'; message: string };

export interface ProofInput {
  getLive(): EngineLive;
  status(): ProofInputStatus;
  enableMotion(): Promise<void>;
  setManualTilt(degrees: number): void;
  releaseManualTilt(): void;
  dispose(): void;
}

/** Input adapter for the isolated glass proof; all poses still pass through SensorFrame and gesture detectors. */
export function createProofInput(deps: {
  win: DeviceWindow & Window;
  clock: Clock;
  log: EventLog;
  onStatus?: (status: ProofInputStatus) => void;
}): ProofInput {
  const { win, clock, log, onStatus } = deps;
  const bus = createBus();
  const engine = createGestureEngine();
  const player = createPlayer(bus, clock);
  const pose = createManualPose(bus, clock, player);
  let current: ProofInputStatus = { mode: 'manual', message: 'Use the slider or enable iPhone motion.' };
  let device: StartResult | undefined;
  let startPromise: Promise<void> | undefined;
  let calibrationFrames: SensorFrame[] | undefined;
  let calibrationTimer: number | undefined;
  let disposed = false;

  const setStatus = (next: ProofInputStatus) => { current = next; onStatus?.(next); };
  const off = bus.subscribe((frame) => {
    if (disposed || (frame.source === 'sensor' && (pose.active() || player.playing()))) return;
    if (calibrationFrames && frame.source === 'sensor') calibrationFrames.push(frame);
    engine.push(frame);
  });
  const beginCalibration = () => {
    if (disposed) return;
    calibrationFrames = [];
    setStatus({ mode: 'calibrating', message: 'Hold the phone however is comfortable and keep it still for two seconds. Tilts are measured from here.' });
    calibrationTimer = clock.setTimeout(() => {
      calibrationTimer = undefined;
      const result = calibrate(calibrationFrames ?? []);
      calibrationFrames = undefined;
      log.add('calibration', result.ok ? 'ready' : result.reason, { proof: true });
      if (result.ok) {
        engine.setCalibration(result.calibration);
        setStatus({ mode: 'sensor', message: 'iPhone motion is active.' });
      } else beginCalibration();
    }, 2000);
  };

  return {
    getLive: () => engine.live(),
    status: () => current,
    enableMotion() {
      if (disposed || current.mode === 'sensor') return Promise.resolve();
      if (startPromise) return startPromise;
      pose.stop();
      engine.reset();
      setStatus({ mode: 'requesting', message: 'Requesting motion access…' });
      // startDeviceSensors calls iOS requestPermission synchronously before this tap handler returns.
      const request = startDeviceSensors({ win, bus, log, runtime: detectRuntime(currentRuntimeEnv(win)) });
      startPromise = request.then((result) => {
        if (disposed) { if (result.mode === 'sensor') result.stop(); return; }
        device = result;
        if (result.mode === 'sensor') beginCalibration();
        else {
          pose.start();
          setStatus({ mode: 'manual', reason: result.reason, message: result.message });
        }
      }).finally(() => { startPromise = undefined; });
      return startPromise;
    },
    setManualTilt(degrees) {
      if (disposed) return;
      pose.set({ rollRad: Math.max(-70, Math.min(70, degrees)) * Math.PI / 180 });
      pose.start();
    },
    releaseManualTilt() {
      if (device?.mode === 'sensor') pose.stop();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (calibrationTimer !== undefined) clock.clearTimeout(calibrationTimer);
      calibrationFrames = undefined;
      pose.stop();
      player.cancel();
      if (device?.mode === 'sensor') device.stop();
      off();
    },
  };
}
