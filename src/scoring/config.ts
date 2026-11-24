import type { LineId, RuleSource, Section } from './types';

export const SCORING = {
  maxAromaMarks: 10, aromaCap: 6, wrongPenalty: 1,
  vintageMaxSpan: 2, abvMaxSpanTenths: 5, regionParentCredit: 0.5,
  /** Quality key from perceivable cues: long finish + aromas in 2+ stages = outstanding; short + primary only = poor. */
  quality: { longFinishSec: 9, shortFinishSec: 5, outstandingStages: 2 },
} as const;

type LineDef = { label: string; section: Section; max: number; source: RuleSource; sourceNote?: string };
const HALF = 'Half credit for one step off is a practice rule.';
export const LINES: Record<LineId, LineDef> = {
  wine: { label: 'Grape / wine', section: 'identity', max: 2, source: 'WP' },
  country: { label: 'Country', section: 'identity', max: 1, source: 'WP' },
  region: { label: 'Region / appellation', section: 'identity', max: 1, source: 'Practice', sourceNote: 'Parent region earns half.' },
  vintage: { label: 'Vintage range', section: 'identity', max: 1, source: 'WP' },
  abv: { label: 'Alcohol % range', section: 'identity', max: 1, source: 'WP' },
  intensity: { label: 'Color intensity', section: 'visual', max: 1, source: 'Practice' },
  hue: { label: 'Color hue', section: 'visual', max: 1, source: 'Practice' },
  healthy: { label: 'Healthy', section: 'aromatic', max: 1, source: 'WP' },
  aromaIntensity: { label: 'Aroma intensity', section: 'aromatic', max: 1, source: 'Practice' },
  aromas: { label: 'Aroma components', section: 'aromas', max: 6, source: 'WP', sourceNote: 'The 1-point penalty size is a practice rule.' },
  carbonation: { label: 'Carbonation', section: 'structure', max: 1, source: 'WP' },
  dryness: { label: 'Dryness', section: 'structure', max: 1, source: 'WP', sourceNote: HALF },
  acidity: { label: 'Acidity', section: 'structure', max: 1, source: 'WP', sourceNote: HALF },
  tannin: { label: 'Tannin', section: 'structure', max: 1, source: 'WP', sourceNote: HALF },
  body: { label: 'Body', section: 'structure', max: 1, source: 'WP', sourceNote: HALF },
  alcohol: { label: 'Alcohol level', section: 'structure', max: 1, source: 'WP', sourceNote: HALF },
  quality: { label: 'Quality', section: 'conclusion', max: 1, source: 'Practice',
    sourceNote: 'Answer follows the cues: a long finish with aromas in two or more stages is outstanding; a short finish with primary aromas only is poor.' },
  readiness: { label: 'Readiness', section: 'conclusion', max: 1, source: 'Practice' },
  comments: { label: 'Comments (self-graded)', section: 'conclusion', max: 1, source: 'Practice' },
};
export const LINE_ORDER = Object.keys(LINES) as LineId[];
