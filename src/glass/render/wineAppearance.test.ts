import { instance } from '../../data/instance';
import { wineProfile } from '../../data/wines';
import { transmittedLight, wineAppearance } from './wineAppearance';

const sample = (id: string, options: { vintage?: number; ageYears?: number } = {}) =>
  wineAppearance(instance(wineProfile(id), { seed: 42, nowYear: 2026, ...options }));

const brightness = ([r, g, b]: readonly [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

test('optical path makes the center darker than the edge for all four wines', () => {
  for (const id of ['sancerre', 'rioja-gran-reserva', 'champagne-nv', 'tawny-10']) {
    const appearance = sample(id);
    expect(brightness(appearance.coreTransmission)).toBeLessThan(brightness(appearance.rimTransmission));
    expect(appearance.coreAbsorption.every((value) => value > 0 && Number.isFinite(value))).toBe(true);
  }
});

test('four wines produce distinct plausible color families without a profile-id lookup', () => {
  const sancerre = sample('sancerre').coreTransmission;
  const champagne = sample('champagne-nv').coreTransmission;
  const rioja = sample('rioja-gran-reserva').coreTransmission;
  const tawny = sample('tawny-10').coreTransmission;

  expect(sancerre[0]).toBeGreaterThan(sancerre[2]); // pale lemon
  expect(champagne[2]).toBeLessThan(sancerre[2]); // deeper gold
  expect(rioja[0]).toBeGreaterThan(rioja[1] * 3); // red core
  expect(tawny[1] / tawny[2]).toBeGreaterThan(rioja[1] / rioja[2]); // amber-brown, not ruby
  expect(brightness(sancerre)).toBeGreaterThan(brightness(rioja));
  expect(brightness(champagne)).toBeGreaterThan(brightness(tawny));
});

test('aged Rioja shifts its thin rim toward brick before its core', () => {
  const young = sample('rioja-gran-reserva', { vintage: 2016 });
  const old = sample('rioja-gran-reserva', { vintage: 2010 });
  const greenToRed = ([r, g]: readonly [number, number, number]) => g / r;

  expect(greenToRed(young.rimReferenceColor)).toBeGreaterThan(greenToRed(young.coreReferenceColor));
  expect(greenToRed(old.rimReferenceColor)).toBeGreaterThan(greenToRed(young.rimReferenceColor));
  expect(greenToRed(old.coreReferenceColor)).toBeGreaterThan(greenToRed(young.coreReferenceColor));
});

test('surface and meniscus colors are derived from transmissive wine instead of opaque paint', () => {
  const red = sample('rioja-gran-reserva');
  expect(red.surfaceTint).toEqual(transmittedLight(red.coreAbsorption, 0.008));
  expect(red.meniscusTint).toEqual(transmittedLight(red.rimAbsorption, 0.02));
  expect(brightness(red.surfaceTint)).toBeGreaterThan(brightness(red.coreTransmission));
});

test('a thin layer of red wine keeps its hue instead of washing out to tan', () => {
  // Andrew on the iPhone: "brown around the rim". A 2 cm layer of the Rioja rim must read brick, not beige.
  const toSrgb = (l: number) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);
  const rim = transmittedLight(sample('rioja-gran-reserva').rimAbsorption, 0.02).map(toSrgb);
  expect(Math.max(...rim) - Math.min(...rim)).toBeGreaterThan(90); // saturated
  expect(rim[1]! / rim[0]!).toBeLessThan(0.75); // green well below red: brick, not tan
  const white = transmittedLight(sample('sancerre').coreAbsorption, 0.02).map(toSrgb);
  expect(white[0]).toBeGreaterThan(230); // whites are unchanged: still pale at a thin path
});
