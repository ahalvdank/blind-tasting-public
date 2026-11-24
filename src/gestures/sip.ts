// sip.ts
import { GESTURE_CONFIG } from './config';
export function createSipDetector(cfg = GESTURE_CONFIG.sip) {
  let since: number | undefined, fired = false;
  return {
    reset() { since = undefined; fired = false; },
    heldMs: (t: number) => (since === undefined ? 0 : t - since),
    push(t: number, pitchRad: number): { event: boolean } {
      if (pitchRad < cfg.releaseRad) { since = undefined; fired = false; return { event: false }; }
      if (pitchRad >= cfg.angleRad) {
        since ??= t;
        if (!fired && t - since >= cfg.holdMs) { fired = true; return { event: true }; }
      }
      return { event: false };
    },
  };
}
