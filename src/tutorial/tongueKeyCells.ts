import { palateParams, type PalateParams } from '../glass/cues';
import type { WineInstance } from '../data/types';

export const KEY_ROWS = ['Tannin', 'Acidity', 'Alcohol', 'Sweetness', 'Bubbles'] as const;
export type KeyRow = typeof KEY_ROWS[number];
export const KEY_COLUMNS = ['Low', 'Medium', 'High'] as const;
const POSITIONS = [0, 3, 6]; // Low, Medium and High on every 7-position scale
const CARBONATION = ['flat', 'spritzy', 'lively'] as const;

const QUIET: PalateParams = { droplets: 0, dropletSize: 0, grain: 0, grainSize: 0, dryHaze: 0, trail: 0, dragLag: 1,
  heatWaves: 0, heatAmp: 0, heatAlpha: 0, glints: 0, glintSize: 0, fizz: 0, fadeMs: 3000 };
const BASE: WineInstance['structure'] = { carbonation: 'flat', drynessPos: 0, acidityPos: 0, tanninPos: null, bodyPos: 3,
  alcoholPos: 0, abvTenths: 130, residualSugarTenthsGPerL: 20, finishSec: 6 };

/** The key's cell for one cue at one level: that cue exactly as a round draws it, every other cue silent. */
export function keyCell(row: KeyRow, column: number): PalateParams {
  const pos = POSITIONS[column]!;
  switch (row) {
    case 'Tannin': {
      const c = palateParams({ ...BASE, tanninPos: pos });
      return { ...QUIET, grain: c.grain, grainSize: c.grainSize, dryHaze: c.dryHaze, trail: c.trail, dragLag: c.dragLag };
    }
    case 'Acidity': {
      const c = palateParams({ ...BASE, acidityPos: pos });
      return { ...QUIET, droplets: c.droplets, dropletSize: c.dropletSize };
    }
    case 'Alcohol': {
      const c = palateParams({ ...BASE, alcoholPos: pos });
      return { ...QUIET, heatWaves: c.heatWaves, heatAmp: c.heatAmp, heatAlpha: c.heatAlpha };
    }
    case 'Sweetness': {
      const c = palateParams({ ...BASE, drynessPos: pos });
      return { ...QUIET, glints: c.glints, glintSize: c.glintSize };
    }
    case 'Bubbles':
      return { ...QUIET, fizz: palateParams({ ...BASE, carbonation: CARBONATION[column]! }).fizz };
  }
}

/** Bubbles are not low/medium/high on the sheet: its columns read flat, spritzy and lively. */
export const columnLabel = (row: KeyRow, column: number) => row === 'Bubbles' ? ['Flat', 'Spritzy', 'Lively'][column]! : KEY_COLUMNS[column]!;
