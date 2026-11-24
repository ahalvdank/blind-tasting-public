import { instance } from './instance';
import { wineProfile } from './wines';
import { qualityFromCues } from './quality';
import type { InstanceAroma } from './types';

const aroma = (stage: InstanceAroma['stage']): InstanceAroma => ({ descriptor: 'lemon', prevalence: 'common', stage });

test('quality follows the cues a taster can perceive: finish length and aromas beyond primary', () => {
  expect(qualityFromCues({ finishSec: 9, aromas: [aroma('primary'), aroma('secondary')] }).quality).toBe('outstanding');
  expect(qualityFromCues({ finishSec: 12, aromas: [aroma('primary')] }).quality).toBe('good'); // long but simple
  expect(qualityFromCues({ finishSec: 7, aromas: [aroma('primary'), aroma('secondary'), aroma('tertiary')] }).quality).toBe('good'); // complex but medium
  expect(qualityFromCues({ finishSec: 4, aromas: [aroma('primary')] }).quality).toBe('poor'); // short and simple
  expect(qualityFromCues({ finishSec: 4, aromas: [aroma('primary'), aroma('tertiary')] }).quality).toBe('good');
});

test('the key explains itself in the terms the taster used', () => {
  expect(qualityFromCues({ finishSec: 9, aromas: [aroma('primary'), aroma('secondary'), aroma('tertiary')] }).reason)
    .toBe('9 s finish (long), aromas in three stages');
  expect(qualityFromCues({ finishSec: 6, aromas: [aroma('primary')] }).reason).toBe('6 s finish (medium), aromas in one stage');
});

test('the four M1 wines land where their cues point', () => {
  const q = (id: string) => instance(wineProfile(id), { seed: 42, nowYear: 2026 }).quality;
  expect(q('sancerre')).toBe('good');
  expect(q('champagne-nv')).toBe('good');
  expect(q('rioja-gran-reserva')).toBe('outstanding');
  expect(q('tawny-10')).toBe('outstanding');
});
