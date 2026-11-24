import { lookStep } from './look';

test('Look enters smoothly, remains bounded, and exits fully', () => {
  const entering = lookStep(0, 1, 0.15);
  expect(entering).toBeGreaterThan(0);
  expect(entering).toBeLessThan(1);
  expect(lookStep(entering, 1, 5)).toBe(1);
  expect(lookStep(entering, 0, 1)).toBe(0);
});

test('Look ignores negative elapsed time and clamps invalid progress', () => {
  expect(lookStep(0.4, 1, -1)).toBe(0.4);
  expect(lookStep(1.5, 0, 0)).toBe(1);
  expect(lookStep(-1, 1, 0)).toBe(0);
});
