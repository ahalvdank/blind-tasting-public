// swirl.ts
import type { SensorFrame, Vec3 } from '../sensors/frame';
import { GESTURE_CONFIG } from './config';
import { cross, dot, normalize, scale, sub } from './vec';
const TAU = 2 * Math.PI;
export function createSwirlDetector(cfg = GESTURE_CONFIG.swirl) {
  let samples: { t: number; d: number }[] = [];
  let prevAng: number | undefined, active = false, boutTurns = 0, lastRotT = -Infinity;
  const turnsSince = (t: number, ms: number) => Math.abs(samples.filter((s) => s.t > t - ms).reduce((a, s) => a + s.d, 0)) / TAU;
  return {
    reset() { samples = []; prevAng = undefined; active = false; boutTurns = 0; lastRotT = -Infinity; },
    push(f: SensorFrame, upUnit: Vec3) {
      const ah = sub(f.accel, scale(upUnit, dot(f.accel, upUnit)));
      let e1 = sub({ x: 1, y: 0, z: 0 }, scale(upUnit, upUnit.x));
      e1 = normalize(e1.x === 0 && e1.y === 0 && e1.z === 0 ? { x: 0, y: 0, z: 1 } : e1);
      const e2 = cross(upUnit, e1);
      const h = { x: dot(ah, e1), y: dot(ah, e2) };
      const mag = Math.hypot(h.x, h.y);
      if (mag >= cfg.minAccel) {
        const ang = Math.atan2(h.y, h.x);
        if (prevAng !== undefined) {
          let d = ang - prevAng;
          while (d > Math.PI) d -= TAU;
          while (d <= -Math.PI) d += TAU;
          if (Math.abs(d) < cfg.maxStepRad) samples.push({ t: f.t, d }); // strict: a 90-degree jump is a direction flip, not rotation
        }
        prevAng = ang;
      } else prevAng = undefined;
      samples = samples.filter((s) => s.t > f.t - cfg.windowMs);
      const turns = turnsSince(f.t, cfg.windowMs);
      const rotatingRecently = turnsSince(f.t, cfg.recentMs) >= cfg.recentMinTurns;
      if (rotatingRecently) lastRotT = f.t;
      if (turns >= cfg.minTurns) { active = true; boutTurns = Math.max(boutTurns, turns); }
      let event: { turns: number } | undefined;
      if (active && f.t - lastRotT >= cfg.endQuietMs) { event = { turns: boutTurns }; active = false; boutTurns = 0; samples = []; }
      return { active, rotatingRecently, turns, vector: h, event };
    },
  };
}
