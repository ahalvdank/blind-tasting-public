// config.ts: every threshold in one place; tuned from traces in M2
const deg = (d: number) => (d * Math.PI) / 180;
export const GESTURE_CONFIG = {
  gapResetMs: 250,
  tilt: { tauMs: 80, clampRad: deg(70) },
  swirl: { minAccel: 1.5, minTurns: 2, windowMs: 2500, recentMs: 150, recentMinTurns: 0.1, endQuietMs: 500, maxStepRad: Math.PI / 2 },
  nose: { pushAccel: 2.0, minPeakSpeed: 0.25, brakeAccel: -1.0, holdAccel: 0.5, holdMs: 600, pushToBrakeMs: 1000, brakeToHoldMs: 800, uprightCos: Math.cos(deg(45)) },
  sip: { angleRad: deg(50), holdMs: 800, releaseRad: deg(30) },
  // Any pose within 70 degrees of upright becomes the zero point, including a phone leaned back at reading angle
  // (Andrew, 2026-09-29). Nearer flat, the screen-plane roll the tilt is measured from is too noisy to use.
  calibration: { minMs: 1500, maxMeanAccel: 0.6, minUpMag: 8, maxUpMag: 11.5, uprightCos: Math.cos(deg(70)) },
} as const;
export type GestureConfig = typeof GESTURE_CONFIG;
