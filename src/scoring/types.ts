import type { Carbonation, Quality, Readiness } from '../data/types';
export interface RoundAnswers {
  wine?: string; country?: string; region?: string;
  vintage?: { lo: number; hi: number } | 'NV';
  abv?: { lo: number; hi: number }; // integer tenths
  intensityPos?: number; huePos?: number;
  healthy?: boolean; aromaIntensityPos?: number;
  aromas: string[]; // descriptor ids, max 10, in the order marked
  carbonation?: Carbonation;
  drynessPos?: number; acidityPos?: number; tanninPos?: number | 'NA'; bodyPos?: number; alcoholPos?: number;
  quality?: Quality; readiness?: Readiness;
  comments: string; commentsSelfGrade?: boolean;
}
export const EMPTY_ANSWERS: RoundAnswers = { aromas: [], comments: '' };
export type RuleSource = 'WP' | 'Practice' | 'Default';
export type Section = 'identity' | 'visual' | 'aromatic' | 'aromas' | 'structure' | 'conclusion';
export type LineId = 'wine' | 'country' | 'region' | 'vintage' | 'abv' | 'intensity' | 'hue' | 'healthy'
  | 'aromaIntensity' | 'aromas' | 'carbonation' | 'dryness' | 'acidity' | 'tannin' | 'body' | 'alcohol'
  | 'quality' | 'readiness' | 'comments';
export interface LineScore {
  line: LineId; label: string; section: Section; points: number; max: number;
  source: RuleSource; sourceNote?: string; call: string; truth: string; why: string;
}
export type AromaOutcome = 'exact' | 'similar' | 'neutral' | 'wrong';
export interface AromaMarkResult { descriptor: string; outcome: AromaOutcome }
export interface ScoreReport {
  lines: LineScore[]; // all 19, in sheet order
  bySection: Record<Section, { points: number; max: number }>;
  autoPoints: number; autoMax: 24;
  selfGraded: { points: 0 | 1; max: 1 };
  aromaMarks: AromaMarkResult[];
}
