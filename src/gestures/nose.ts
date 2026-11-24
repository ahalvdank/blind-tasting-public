// nose.ts
import type { SensorFrame } from '../sensors/frame';
import { GESTURE_CONFIG } from './config';
import { norm } from './vec';
export type NosePhase = 'idle' | 'push' | 'brake' | 'hold';
export function createNoseDetector(cfg = GESTURE_CONFIG.nose) {
  let phase: NosePhase = 'idle', v = 0, peak = 0, since = 0, lastT: number | undefined;
  const idle = () => { phase = 'idle'; v = 0; peak = 0; };
  return {
    reset() { idle(); lastT = undefined; },
    phase: () => phase,
    /** `uprightCos`: cosine of the angle between the phone's up and its calibrated zero pose. */
    push(f: SensorFrame, uprightCos: number, suppressed: boolean): { event: boolean } {
      const dt = lastT === undefined ? 0 : (f.t - lastT) / 1000;
      lastT = f.t;
      const az = f.accel.z, mag = norm(f.accel);
      if (phase === 'idle') {
        if (!suppressed && uprightCos >= cfg.uprightCos && az >= cfg.pushAccel) { phase = 'push'; since = f.t; v = az * dt; peak = v; }
        return { event: false };
      }
      v += az * dt; peak = Math.max(peak, v);
      if (phase === 'push') {
        if (az <= cfg.brakeAccel && peak >= cfg.minPeakSpeed) { phase = 'brake'; since = f.t; }
        else if (f.t - since > cfg.pushToBrakeMs) idle();
      } else if (phase === 'brake') {
        if (mag < cfg.holdAccel) { phase = 'hold'; since = f.t; }
        else if (f.t - since > cfg.brakeToHoldMs) idle();
      } else if (phase === 'hold') {
        if (mag >= cfg.holdAccel) idle();
        else if (f.t - since >= cfg.holdMs) { idle(); return { event: true }; }
      }
      return { event: false };
    },
  };
}
