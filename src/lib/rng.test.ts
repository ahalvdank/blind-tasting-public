import { mulberry32, randInt } from './rng';
test('deterministic per seed, in [0,1)', () => {
  const a = mulberry32(42), b = mulberry32(42);
  const xs = Array.from({ length: 100 }, a);
  expect(xs).toEqual(Array.from({ length: 100 }, b));
  expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
});
test('randInt is inclusive at both ends', () => {
  const r = mulberry32(7);
  const seen = new Set(Array.from({ length: 2000 }, () => randInt(r, 3, 6)));
  expect([...seen].sort()).toEqual([3, 4, 5, 6]);
});
