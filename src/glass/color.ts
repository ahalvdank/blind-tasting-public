export type RGB = [number, number, number];
export const HUE_STOPS: Record<'white' | 'red', RGB[]> = {
  white: [[223, 231, 164], [239, 223, 154], [229, 189, 92], [195, 132, 44], [133, 86, 42]],  // Greenish, Straw, Golden-Yellow, Amber, Brown
  red: [[74, 18, 68], [109, 14, 45], [133, 25, 30], [151, 58, 30], [105, 58, 30]],           // Purple, Ruby-Red, Red, Brick-Red, Brown
};
export function hueColor(list: 'white' | 'red', hueValue: number): RGB {
  const stops = HUE_STOPS[list];
  const x = Math.min(4, Math.max(0, hueValue)), i = Math.min(3, Math.floor(x)), f = x - i;
  const a = stops[i]!, b = stops[i + 1]!;
  return [0, 1, 2].map((k) => Math.round(a[k]! + (b[k]! - a[k]!) * f)) as RGB;
}
/** Beer-Lambert density per unit path. White intensity 0..2 (Watery..Medium), red 0..2 (Medium..Opaque). Tuned in M2 from the cue check. */
export function opticalDensity(list: 'white' | 'red', intensityValue: number): number {
  const v = Math.min(2, Math.max(0, intensityValue));
  return list === 'white' ? 0.1 + 0.25 * v : 1.2 + 1.4 * v;
}
