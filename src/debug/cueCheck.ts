import { mulberry32 } from '../lib/rng';
import { positionCount, type ScaleId } from '../scoring/scales';

export type CueLine = 'whiteIntensity' | 'redIntensity' | 'whiteHue' | 'redHue' | 'acidity' | 'tannin' | 'alcohol' | 'dryness';
export interface CueTrial { line: CueLine; lowerPos: number; higherPos: number; higherSide: 'A' | 'B' }

export function cueTrials(line: CueLine, n: number, seed: number): CueTrial[] {
  const random = mulberry32(seed);
  const sides = Array.from({ length: n }, (_, i) => i < Math.ceil(n / 2) ? 'A' as const : 'B' as const);
  for (let i = sides.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [sides[i], sides[j]] = [sides[j]!, sides[i]!];
  }
  return sides.map((higherSide) => {
    const lowerPos = Math.floor(random() * (positionCount(line as ScaleId) - 1));
    return { line, lowerPos, higherPos: lowerPos + 1, higherSide };
  });
}

export function cueSummary(results: { trial: CueTrial; picked: 'A' | 'B' }[], threshold = 0.8):
  Partial<Record<CueLine, { n: number; correct: number; accuracy: number; verdict: 'keep' | 'collapse' }>> {
  const grouped = new Map<CueLine, { n: number; correct: number }>();
  for (const { trial, picked } of results) {
    const x = grouped.get(trial.line) ?? { n: 0, correct: 0 };
    x.n++;
    if (picked === trial.higherSide) x.correct++;
    grouped.set(trial.line, x);
  }
  const out: Partial<Record<CueLine, { n: number; correct: number; accuracy: number; verdict: 'keep' | 'collapse' }>> = {};
  for (const [line, { n, correct }] of grouped) {
    const accuracy = correct / n;
    out[line] = { n, correct, accuracy, verdict: accuracy >= threshold ? 'keep' : 'collapse' };
  }
  return out;
}
