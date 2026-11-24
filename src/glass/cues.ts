import type { WineInstance } from '../data/types';
type S = WineInstance['structure'];
export interface LegParams {
  count: number;
  speedMetresPerSec: number;
  thicknessMetres: number;
  lifetimeSec: number;
}
/**
 * How the tongue shows each structure line, scaled so low, medium and high read differently on a phone.
 * Tannin: `grain` flecks of `grainSize` px, a `dryHaze` (0-1), a scraped `trail` where you drag (0-1) and a marker
 * that closes `dragLag` of the gap per 60 Hz frame (1 = no lag). Acidity: `droplets` of `dropletSize` px along the
 * edges. Alcohol: `heatWaves` rising `heatAmp` px at `heatAlpha`. Sweetness: `glints` of `glintSize` px at the tip.
 */
export interface PalateParams {
  droplets: number; dropletSize: number;
  grain: number; grainSize: number; dryHaze: number; trail: number; dragLag: number;
  heatWaves: number; heatAmp: number; heatAlpha: number;
  glints: number; glintSize: number;
  fizz: number; fadeMs: number;
}
export function legParams(s: S): LegParams {
  const alcohol = Math.max(0, Math.min(1, (s.abvTenths - 110) / 90));
  const sugar = Math.max(0, Math.min(1, Math.log1p(s.residualSugarTenthsGPerL / 10) / Math.log1p(110)));
  const speedMetresPerSec = 0.008 / (1 + alcohol * 1.2 + sugar * 0.7);
  return {
    count: Math.round(5 + alcohol * 5 + sugar * 3),
    speedMetresPerSec,
    thicknessMetres: 0.00035 + alcohol * 0.0003 + sugar * 0.0002,
    lifetimeSec: 3.5 + alcohol * 2.5 + sugar * 2.5,
  };
}
export function palateParams(s: S): PalateParams {
  const t = s.tanninPos; // positions 0-6 on every scale here; null means the wine has no tannin line
  return {
    droplets: Math.round(4 + s.acidityPos * 3),
    dropletSize: 1.6 + s.acidityPos * 0.5,
    grain: t === null ? 0 : Math.round(40 + t * 45),
    grainSize: t === null ? 0 : 1.2 + t * 0.35,
    dryHaze: t === null ? 0 : 0.1 + t * 0.07,
    trail: t === null ? 0 : 0.3 + t * 0.1,
    dragLag: t === null ? 1 : 0.3 - t * 0.04,
    heatWaves: 1 + Math.round(s.alcoholPos / 2),
    heatAmp: 3 + s.alcoholPos * 2,
    heatAlpha: 0.2 + s.alcoholPos * 0.1,
    glints: Math.round(s.drynessPos * 3),
    glintSize: 1.5 + s.drynessPos * 0.4,
    fizz: s.carbonation === 'lively' ? 50 : s.carbonation === 'spritzy' ? 20 : 0,
    // Lit for exactly the finish: ramp in, hold to 3 s, then fade out so it goes dark at finishSec after the sip.
    fadeMs: Math.max(1, s.finishSec - 3) * 1000,
  };
}
