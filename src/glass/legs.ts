import type { LegParams } from './cues';

export interface Leg {
  azimuth: number;
  startOffsetMetres: number;
  pace: number;
  bornSec: number;
  ageSec: number;
  distanceMetres: number;
  opacity: number;
}

/** A fresh swirl replaces the previous cohort. Angles stay stable for seeded visual review. */
export function spawnLegs(params: LegParams, nowSec: number): Leg[] {
  const fraction = (value: number) => value - Math.floor(value);
  return Array.from({ length: params.count }, (_, index) => ({
    azimuth: Math.PI * (index + 0.5 + (fraction(Math.sin(index * 12.9898) * 43758.5453) - 0.5) * 0.55) / params.count,
    startOffsetMetres: (fraction(Math.sin(index * 33.127 + 1) * 19571.413) - 0.5) * 0.011,
    pace: 0.7 + fraction(Math.sin(index * 78.23 + 2) * 29345.123) * 0.6,
    bornSec: nowSec,
    ageSec: 0,
    distanceMetres: 0,
    opacity: 1,
  }));
}

/** Age by wall time so a suspended page cannot leave permanent legs on the bowl. */
export function legStep(legs: Leg[], params: LegParams, nowSec: number): Leg[] {
  return legs.flatMap((leg) => {
    const ageSec = Math.max(0, nowSec - leg.bornSec);
    if (ageSec >= params.lifetimeSec) return [];
    const fraction = ageSec / params.lifetimeSec;
    return [{
      ...leg,
      ageSec,
      distanceMetres: ageSec * params.speedMetresPerSec * leg.pace,
      opacity: (1 - fraction) ** 1.5,
    }];
  });
}
