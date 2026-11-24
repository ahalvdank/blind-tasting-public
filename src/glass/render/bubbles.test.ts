import { bubbleSeeds } from './bubbles';

test('bubble seeds are deterministic, varied, and contained in the flute core', () => {
  const first = bubbleSeeds(42, 96);
  expect(first).toEqual(bubbleSeeds(42, 96));
  expect(first).not.toEqual(bubbleSeeds(43, 96));
  expect(first).toHaveLength(96);
  for (const bubble of first) {
    expect(Math.hypot(bubble.x, bubble.z)).toBeLessThan(0.015);
    expect(bubble.phase).toBeGreaterThanOrEqual(0);
    expect(bubble.phase).toBeLessThan(1);
    expect(bubble.speed).toBeGreaterThan(0);
  }
});
