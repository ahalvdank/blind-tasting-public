import { SCORING } from '../scoring/config';
import type { InstanceAroma, Quality } from './types';

export interface QualityKey { quality: Quality; reason: string }

const STAGES = ['no stages', 'one stage', 'two stages', 'three stages'] as const;

/**
 * The quality answer follows the cues a taster can perceive (Andrew, 2026-09-29): how long the finish lasts on the
 * tongue and whether aromas go beyond the primary stage. A long finish with aromas in two or more stages is
 * outstanding; a short finish with primary aromas only is poor; everything else is good. Thresholds live in SCORING.
 */
export function qualityFromCues(cues: { finishSec: number; aromas: InstanceAroma[]; faultName?: string }): QualityKey {
  if (cues.faultName) return { quality: 'poor', reason: `a faulted wine (${cues.faultName}) is poor` };
  const { longFinishSec, shortFinishSec, outstandingStages } = SCORING.quality;
  const stages = new Set(cues.aromas.map((a) => a.stage)).size;
  const length = cues.finishSec >= longFinishSec ? 'long' : cues.finishSec < shortFinishSec ? 'short' : 'medium';
  const quality: Quality = length === 'long' && stages >= outstandingStages ? 'outstanding'
    : length === 'short' && stages <= 1 ? 'poor' : 'good';
  return { quality, reason: `${cues.finishSec} s finish (${length}), aromas in ${STAGES[Math.min(stages, 3)]}` };
}
