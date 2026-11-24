// tilt.ts
import type { SensorFrame, Vec3 } from '../sensors/frame';
import { applyCalibration, type Calibration } from './calibration';
import { GESTURE_CONFIG } from './config';
export const rollOf = (up: Vec3) => Math.atan2(-up.x, up.y);
export const pitchOf = (up: Vec3) => Math.atan2(-up.z, Math.hypot(up.x, up.y));
export const surfaceAngleCanvas = (rollRad: number) => -rollRad;
export interface TiltFilter { push(f: SensorFrame, c: Calibration): { rollRad: number; pitchRad: number }; reset(): void }
export function createTiltFilter(tauMs: number = GESTURE_CONFIG.tilt.tauMs, clampRad: number = GESTURE_CONFIG.tilt.clampRad): TiltFilter {
  let roll: number | undefined, pitch = 0, lastT: number | undefined;
  return {
    push(f, c) {
      const up = applyCalibration(f, c).up;
      const r = Math.max(-clampRad, Math.min(clampRad, rollOf(up) - rollOf(c.ref)));
      const p = pitchOf(up) - pitchOf(c.ref);
      if (roll === undefined || lastT === undefined) { roll = r; pitch = p; }
      else { const k = 1 - Math.exp(-(f.t - lastT) / tauMs); roll += k * (r - roll); pitch += k * (p - pitch); }
      lastT = f.t;
      return { rollRad: roll, pitchRad: pitch };
    },
    reset() { roll = undefined; lastT = undefined; pitch = 0; },
  };
}
