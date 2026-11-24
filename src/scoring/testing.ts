import type { WineInstance } from '../data/types';
import type { RoundAnswers } from './types';

export function perfectAnswers(w: WineInstance): RoundAnswers {
  const s = w.structure;
  return {
    wine: w.answer.wine, country: w.answer.country, region: w.answer.region,
    vintage: w.vintage === 'NV' ? 'NV' : { lo: w.vintage, hi: w.vintage },
    abv: { lo: s.abvTenths, hi: s.abvTenths },
    intensityPos: w.appearance.intensityPos, huePos: w.appearance.huePos,
    healthy: w.healthy, aromaIntensityPos: w.aromaIntensityPos,
    aromas: w.aromas.slice(0, 10).map((a) => a.descriptor),
    carbonation: s.carbonation, drynessPos: s.drynessPos, acidityPos: s.acidityPos,
    tanninPos: s.tanninPos ?? 'NA', bodyPos: s.bodyPos, alcoholPos: s.alcoholPos,
    quality: w.quality, readiness: w.readiness, comments: '',
  };
}
