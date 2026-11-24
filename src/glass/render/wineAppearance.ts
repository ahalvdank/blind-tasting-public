import type { WineInstance } from '../../data/types';
import { hueColor, opticalDensity, type RGB as ByteRGB } from '../color';

export type LinearRGB = [number, number, number];

/** The path at which a wine's core shows its reference colour; the top-down Look view anchors its core here. */
export const CORE_PATH_METRES = 0.08;
const RIM_PATH_METRES = 0.02;
const REFERENCE_DENSITY = { white: 0.35, red: 2.5 } as const;
/**
 * Red pigment absorbs green and blue several times more strongly than red; three RGB channels fitted to one dark
 * reference color make that ratio too flat, so a thin rim or leg washed out to tan ("brown around the rim").
 * Sharpening the red list's densities, with the red channel held fixed so the dark core stays put, keeps thin
 * layers in their hue: brick at an aged rim, amber for tawny, pink-purple for a young ruby. Whites are unchanged.
 */
const RED_CHROMA_GAMMA = 1.5;

function linearize(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function linearColor(color: ByteRGB): LinearRGB {
  return color.map(linearize) as LinearRGB;
}

export function transmittedLight(absorption: LinearRGB, pathMetres: number): LinearRGB {
  const path = Math.max(0, pathMetres);
  return absorption.map((channel) => Math.exp(-channel * path)) as LinearRGB;
}

function absorptionFor(color: LinearRGB, densityScale: number, list: 'white' | 'red'): LinearRGB {
  const density = color.map((channel) => -Math.log(Math.max(channel, 0.001)));
  const shaped = list === 'red' ? density.map((d) => d ** RED_CHROMA_GAMMA * density[0]! / density[0]! ** RED_CHROMA_GAMMA) : density;
  return shaped.map((d) => d * densityScale / CORE_PATH_METRES) as LinearRGB;
}

export interface WineAppearance {
  /** Beer-Lambert absorption coefficients per metre, in linear-light RGB. */
  coreAbsorption: LinearRGB;
  rimAbsorption: LinearRGB;
  /** Linear transmitted light at representative 80 mm and 20 mm paths. */
  coreTransmission: LinearRGB;
  rimTransmission: LinearRGB;
  /** Thin surface and slightly deeper meniscus colors, in linear light. */
  surfaceTint: LinearRGB;
  meniscusTint: LinearRGB;
  /** Full-path hue references for comparing age-driven core/rim color separately. */
  coreReferenceColor: LinearRGB;
  rimReferenceColor: LinearRGB;
}

export function wineAppearance(inst: WineInstance): WineAppearance {
  const coreReferenceColor = linearColor(hueColor(inst.list, inst.appearance.hueValue));
  const rimReferenceColor = linearColor(hueColor(inst.list, inst.appearance.rimHueValue));
  const densityScale = opticalDensity(inst.list, inst.appearance.intensityValue) / REFERENCE_DENSITY[inst.list];
  const coreAbsorption = absorptionFor(coreReferenceColor, densityScale, inst.list);
  const rimAbsorption = absorptionFor(rimReferenceColor, densityScale, inst.list);
  const surfacePath = inst.style === 'sparkling' ? 0.006 : inst.style === 'fortified' ? 0.01 : 0.008;
  return {
    coreAbsorption,
    rimAbsorption,
    coreTransmission: transmittedLight(coreAbsorption, CORE_PATH_METRES),
    rimTransmission: transmittedLight(rimAbsorption, RIM_PATH_METRES),
    surfaceTint: transmittedLight(coreAbsorption, surfacePath),
    meniscusTint: transmittedLight(rimAbsorption, RIM_PATH_METRES),
    coreReferenceColor,
    rimReferenceColor,
  };
}
