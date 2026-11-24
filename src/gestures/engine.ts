import type { InputSource, SensorFrame } from '../sensors/frame';
import { applyCalibration, DEFAULT_CALIBRATION, type Calibration } from './calibration';
import { GESTURE_CONFIG } from './config';
import { createNoseDetector } from './nose';
import { createSipDetector } from './sip';
import { createSwirlDetector } from './swirl';
import { createTiltFilter } from './tilt';
import { dot, normalize } from './vec';

export type GestureEvent =
  | { type: 'swirl'; turns: number; source: InputSource; t: number }
  | { type: 'sniff'; source: InputSource; t: number }
  | { type: 'sip'; source: InputSource; t: number };
export interface EngineLive {
  rollRad: number; pitchRad: number; swirlActive: boolean; swirlVector: { x: number; y: number };
  nosePhase: 'idle' | 'push' | 'brake' | 'hold'; sipHeldMs: number; debug: Record<string, number | string | boolean>;
}
export interface GestureEngine { setCalibration(c: Calibration): void; push(f: SensorFrame): GestureEvent[]; live(): EngineLive; reset(): void }

export function createGestureEngine(): GestureEngine {
  let cal = DEFAULT_CALIBRATION, lastT: number | undefined, lastSource: InputSource | undefined;
  const tilt = createTiltFilter(), swirl = createSwirlDetector(), nose = createNoseDetector(), sip = createSipDetector();
  let live: EngineLive = { rollRad: 0, pitchRad: 0, swirlActive: false, swirlVector: { x: 0, y: 0 }, nosePhase: 'idle', sipHeldMs: 0, debug: {} };
  const resetAll = () => { tilt.reset(); swirl.reset(); nose.reset(); sip.reset(); };
  return {
    setCalibration(c) { cal = c; resetAll(); },
    reset() { resetAll(); lastT = undefined; lastSource = undefined; },
    live: () => live,
    push(raw) {
      if (lastT !== undefined && (raw.t <= lastT || raw.t - lastT > GESTURE_CONFIG.gapResetMs || raw.source !== lastSource)) resetAll();
      lastT = raw.t;
      lastSource = raw.source;
      const f = applyCalibration(raw, cal);
      const upUnit = normalize(f.up);
      const { rollRad, pitchRad } = tilt.push(raw, cal);
      const s = swirl.push(f, upUnit);
      // Upright enough to sniff is measured from the calibrated pose, the round's zero point.
      const n = nose.push(f, dot(upUnit, normalize(cal.ref)), s.rotatingRecently);
      const p = sip.push(f.t, pitchRad);
      const events: GestureEvent[] = [];
      if (s.event) events.push({ type: 'swirl', turns: s.event.turns, source: f.source, t: f.t });
      if (n.event) events.push({ type: 'sniff', source: f.source, t: f.t });
      if (p.event) events.push({ type: 'sip', source: f.source, t: f.t });
      live = {
        rollRad, pitchRad, swirlActive: s.active || s.rotatingRecently, swirlVector: s.vector,
        nosePhase: nose.phase(), sipHeldMs: sip.heldMs(f.t),
        debug: {
          turns: +s.turns.toFixed(2), rotating: s.rotatingRecently,
          swirlState: s.active ? 'active' : s.rotatingRecently ? 'rotating' : 'idle',
          swirlReason: s.active ? 'waiting for quiet end' : `${s.turns.toFixed(2)} / ${GESTURE_CONFIG.swirl.minTurns} turns`,
          nose: nose.phase(),
          noseReason: s.rotatingRecently ? 'suppressed while swirling' :
            n.event ? 'sniff detected' : nose.phase() === 'idle' ? 'waiting for upright forward push' :
              nose.phase() === 'push' ? 'waiting for braking' : nose.phase() === 'brake' ? 'waiting for stillness' : 'holding still',
          pitchDeg: Math.round((pitchRad * 180) / Math.PI),
          sipState: p.event ? 'detected' : sip.heldMs(f.t) > 0 ? 'holding' : 'idle',
          sipReason: p.event ? 'sip detected' : pitchRad < GESTURE_CONFIG.sip.angleRad ? 'waiting for tilt' :
            `${Math.max(0, Math.round(sip.heldMs(f.t)))} / ${GESTURE_CONFIG.sip.holdMs} ms hold`,
        },
      };
      return events;
    },
  };
}
