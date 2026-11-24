export type ScaleId = 'whiteIntensity' | 'redIntensity' | 'whiteHue' | 'redHue' | 'aromaIntensity'
  | 'dryness' | 'acidity' | 'tannin' | 'body' | 'alcohol';
export type ScaleKind = 'midpoint' | 'plusminus';
export interface ScaleDef { id: ScaleId; kind: ScaleKind; levels: readonly string[]; halfCredit: boolean }

const def = (id: ScaleId, kind: ScaleKind, levels: string[], halfCredit: boolean): ScaleDef => ({ id, kind, levels, halfCredit });

export const SCALES: Record<ScaleId, ScaleDef> = {
  whiteIntensity: def('whiteIntensity', 'plusminus', ['Watery', 'Pale', 'Medium'], false),
  redIntensity: def('redIntensity', 'plusminus', ['Medium', 'Deep', 'Opaque'], false),
  whiteHue: def('whiteHue', 'midpoint', ['Greenish', 'Straw', 'Golden-Yellow', 'Amber', 'Brown'], false),
  redHue: def('redHue', 'midpoint', ['Purple', 'Ruby-Red', 'Red', 'Brick-Red', 'Brown'], false),
  aromaIntensity: def('aromaIntensity', 'plusminus', ['Muted', 'Lightly aromatic', 'Fairly aromatic', 'Highly aromatic'], true),
  dryness: def('dryness', 'plusminus', ['Dry', 'Off-dry', 'Sweet'], true),
  acidity: def('acidity', 'plusminus', ['Low', 'Medium', 'High'], true),
  tannin: def('tannin', 'plusminus', ['Low', 'Medium', 'High'], true),
  body: def('body', 'plusminus', ['Light', 'Medium', 'Full'], true),
  alcohol: def('alcohol', 'plusminus', ['Mild', 'Warmth', 'Spicy'], true),
};

const steps = (kind: ScaleKind) => (kind === 'midpoint' ? 2 : 3);
const MINUS = '−';
const EN_DASH = '–';

export function positionCount(id: ScaleId): number {
  const s = SCALES[id];
  return (s.levels.length - 1) * steps(s.kind) + 1;
}

export function positionOf(id: ScaleId, levelIndex: number, mod?: '+' | '-' | 'between'): number {
  const s = SCALES[id];
  const base = levelIndex * steps(s.kind);
  let pos = base;
  if (mod === 'between') {
    if (s.kind !== 'midpoint') throw new RangeError(`${id} has no midpoints`);
    pos = base + 1;
  } else if (mod) {
    if (s.kind !== 'plusminus') throw new RangeError(`${id} has no +/- nudges`);
    pos = base + (mod === '+' ? 1 : -1);
  }
  if (!Number.isInteger(levelIndex) || pos < 0 || pos >= positionCount(id)) {
    throw new RangeError(`position out of range for ${id}: level ${levelIndex} ${mod ?? ''}`);
  }
  return pos;
}

export function labelOf(id: ScaleId, pos: number): string {
  const s = SCALES[id];
  const k = steps(s.kind);
  const i = Math.floor(pos / k);
  const r = pos % k;
  if (s.kind === 'midpoint') return r === 0 ? s.levels[i]! : `${s.levels[i]}${EN_DASH}${s.levels[i + 1]}`;
  if (r === 0) return s.levels[i]!;
  return r === 1 ? `${s.levels[i]}+` : `${s.levels[i + 1]}${MINUS}`;
}

export function roundToPosition(id: ScaleId, value: number): number {
  const p = Math.round(value * steps(SCALES[id].kind));
  return Math.min(positionCount(id) - 1, Math.max(0, p));
}

export function scalePoints(id: ScaleId, truthPos: number, callPos?: number): 0 | 0.5 | 1 {
  if (callPos === undefined) return 0;
  const d = Math.abs(truthPos - callPos);
  if (d === 0) return 1;
  return d === 1 && SCALES[id].halfCredit ? 0.5 : 0;
}

const ALCOHOL_BAND_UPPER_TENTHS = [104, 110, 117, 127, 134, 141] as const;

export function alcoholPositionFromAbv(tenths: number): number {
  if (!Number.isInteger(tenths)) throw new TypeError(`ABV must be integer tenths, got ${tenths}`);
  const i = ALCOHOL_BAND_UPPER_TENTHS.findIndex((upper) => tenths <= upper);
  return i === -1 ? 6 : i;
}
