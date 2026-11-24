import { positionCount, positionOf, labelOf, roundToPosition, scalePoints, alcoholPositionFromAbv } from './scales';

describe('positions', () => {
  test('counts', () => {
    expect(positionCount('whiteHue')).toBe(9);
    expect(positionCount('whiteIntensity')).toBe(7);
    expect(positionCount('aromaIntensity')).toBe(10);
  });
  test('plus/minus positions', () => {
    expect(positionOf('acidity', 0)).toBe(0);
    expect(positionOf('acidity', 0, '+')).toBe(1);
    expect(positionOf('acidity', 1, '-')).toBe(2);
    expect(positionOf('acidity', 1)).toBe(3);
    expect(() => positionOf('acidity', 0, '-')).toThrow(RangeError);
    expect(() => positionOf('acidity', 2, '+')).toThrow(RangeError);
    expect(() => positionOf('acidity', 0, 'between')).toThrow(RangeError);
  });
  test('midpoint positions', () => {
    expect(positionOf('whiteHue', 0, 'between')).toBe(1);
    expect(positionOf('whiteHue', 1)).toBe(2);
    expect(() => positionOf('whiteHue', 4, 'between')).toThrow(RangeError);
    expect(() => positionOf('whiteHue', 1, '+')).toThrow(RangeError);
  });
  test('labels', () => {
    expect(labelOf('acidity', 1)).toBe('Low+');
    expect(labelOf('acidity', 2)).toBe('Medium−');
    expect(labelOf('redIntensity', 4)).toBe('Deep+');
    expect(labelOf('whiteHue', 1)).toBe('Greenish–Straw');
    expect(labelOf('whiteHue', 8)).toBe('Brown');
  });
  test('rounding continuous values, clamped', () => {
    expect(roundToPosition('whiteHue', 0.6)).toBe(1);
    expect(roundToPosition('whiteHue', 0.8)).toBe(2);
    expect(roundToPosition('whiteHue', 5)).toBe(8);
    expect(roundToPosition('whiteHue', -1)).toBe(0);
    expect(roundToPosition('acidity', 1.4)).toBe(4);
  });
});

describe('scalePoints', () => {
  test('half-credit lines', () => {
    expect(scalePoints('acidity', 0, 0)).toBe(1);
    expect(scalePoints('acidity', 0, 1)).toBe(0.5);
    expect(scalePoints('acidity', 1, 0)).toBe(0.5);
    expect(scalePoints('acidity', 3, 1)).toBe(0);
    expect(scalePoints('acidity', 3, undefined)).toBe(0);
  });
  test('color lines are exact-only', () => {
    expect(scalePoints('whiteHue', 1, 2)).toBe(0);
    expect(scalePoints('whiteHue', 1, 0)).toBe(0);
    expect(scalePoints('redIntensity', 4, 5)).toBe(0);
    expect(scalePoints('redIntensity', 4, 4)).toBe(1);
  });
});

describe('alcohol bands (integer tenths)', () => {
  test.each([
    [104, 0], [105, 1], [110, 1], [111, 2], [117, 2], [118, 3], [127, 3],
    [128, 4], [134, 4], [135, 5], [141, 5], [142, 6], [200, 6],
  ])('%i tenths -> position %i', (t, p) => expect(alcoholPositionFromAbv(t)).toBe(p));
  test('rejects non-integers', () => expect(() => alcoholPositionFromAbv(13.5)).toThrow(TypeError));
});
