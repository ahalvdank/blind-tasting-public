// calibration.ts
import type { SensorFrame, Vec3 } from '../sensors/frame';
import { GESTURE_CONFIG } from './config';
import { add, norm, normalize, scale } from './vec';
export interface Calibration { ref: Vec3; inverted: boolean }
export const DEFAULT_CALIBRATION: Calibration = { ref: { x: 0, y: 1, z: 0 }, inverted: false };
export function calibrate(frames: SensorFrame[]) {
  const c = GESTURE_CONFIG.calibration;
  if (frames.length < 2 || frames[frames.length - 1]!.t - frames[0]!.t < c.minMs) return { ok: false as const, reason: 'noData' as const };
  const meanAccel = frames.reduce((s, f) => s + norm(f.accel), 0) / frames.length;
  if (meanAccel > c.maxMeanAccel) return { ok: false as const, reason: 'moving' as const };
  let up = scale(frames.reduce((s, f) => add(s, f.up), { x: 0, y: 0, z: 0 }), 1 / frames.length);
  if (norm(up) < c.minUpMag || norm(up) > c.maxUpMag) return { ok: false as const, reason: 'noData' as const };
  const inverted = up.y < 0;
  if (inverted) up = scale(up, -1);
  const ref = normalize(up);
  if (ref.y < c.uprightCos) return { ok: false as const, reason: 'notUpright' as const };
  return { ok: true as const, calibration: { ref, inverted } };
}
export function applyCalibration(f: SensorFrame, c: Calibration): SensorFrame {
  return c.inverted ? { ...f, up: scale(f.up, -1), accel: scale(f.accel, -1) } : f;
}
