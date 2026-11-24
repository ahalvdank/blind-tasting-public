import type { GlassShape } from '../../data/types';

const MAX_TILT = 70 * Math.PI / 180;
/** The glass tilts this much more than the phone (Andrew, 2026-10-01): 30 degrees of phone gives 45 of glass, and
 * full tilt comes at about 47, before iOS turns the page to landscape. */
export const TILT_GAIN = 1.5;

/**
 * The glass on screen tilts the way the phone does (Andrew, 2026-09-29). A phone tilted left has a negative
 * detector roll, and three.js turns a positive z rotation counter-clockwise (a lean to the left), so roll flips
 * sign. Pitch already agrees: tipping the top toward you is positive and brings the glass's top toward the viewer.
 */
export function glassPose(rollRad: number, pitchRad: number) {
  return {
    roll: Math.max(-MAX_TILT, Math.min(MAX_TILT, -rollRad * TILT_GAIN)),
    pitch: Math.max(-MAX_TILT, Math.min(MAX_TILT, pitchRad * TILT_GAIN)),
  };
}

export function modelUrl(shape: GlassShape): string {
  if (shape === 'standard' || shape === 'flute' || shape === 'port') return `/glass/${shape}.glb`;
  throw new Error(`No M1 Blender model for ${shape} glass`);
}
