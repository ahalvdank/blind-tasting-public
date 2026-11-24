import { keyCell, KEY_ROWS, columnLabel } from './tongueKeyCells';

test('each key row shows only its own cue', () => {
  const tannin = keyCell('Tannin', 2);
  expect(tannin.grain).toBeGreaterThan(0);
  expect([tannin.droplets, tannin.heatWaves, tannin.glints, tannin.fizz]).toEqual([0, 0, 0, 0]);
  const acidity = keyCell('Acidity', 1);
  expect(acidity.droplets).toBeGreaterThan(0);
  expect([acidity.grain, acidity.heatWaves, acidity.glints, acidity.fizz]).toEqual([0, 0, 0, 0]);
});

test('every row grows from low to high', () => {
  const size = (row: typeof KEY_ROWS[number], c: number) => {
    const k = keyCell(row, c);
    return k.grain * k.grainSize + k.droplets * k.dropletSize + k.heatWaves * k.heatAlpha + k.glints + k.fizz;
  };
  for (const row of KEY_ROWS) {
    expect(size(row, 1), row).toBeGreaterThan(size(row, 0));
    expect(size(row, 2), row).toBeGreaterThan(size(row, 1));
  }
});

test('bone dry and flat show nothing; bubbles read as the sheet does', () => {
  expect(keyCell('Sweetness', 0).glints).toBe(0);
  expect(keyCell('Bubbles', 0).fizz).toBe(0);
  expect([0, 1, 2].map((c) => columnLabel('Bubbles', c))).toEqual(['Flat', 'Spritzy', 'Lively']);
  expect(columnLabel('Tannin', 1)).toBe('Medium');
});
