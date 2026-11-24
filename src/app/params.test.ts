import { parseParams } from './params';
test('parses flags and rejects junk', () => {
  expect(parseParams('?manual=1&wine=sancerre&seed=42&mode=exam&debug=1')).toMatchObject({ manual: true, debug: true, wine: 'sancerre', seed: 42, mode: 'exam' });
  expect(parseParams('?wine=nope&seed=4.5')).toMatchObject({ wine: undefined, seed: undefined, manual: false });
});

test('fault forces a known fault, or none; anything else leaves it to the seed', () => {
  expect(parseParams('?fault=oxidized').fault).toBe('oxidized');
  expect(parseParams('?fault=cork-taint').fault).toBe('cork-taint');
  expect(parseParams('?fault=none').fault).toBeNull();
  expect(parseParams('?fault=corked').fault).toBeUndefined();
  expect(parseParams('').fault).toBeUndefined();
});

test('tone selects a known tone map; anything else leaves it off', () => {
  expect(parseParams('?tone=agx').tone).toBe('agx');
  expect(parseParams('?tone=neutral').tone).toBe('neutral');
  expect(parseParams('?tone=aces').tone).toBe('aces');
  expect(parseParams('?tone=none').tone).toBe('none');
  expect(parseParams('?tone=filmic').tone).toBeUndefined();
  expect(parseParams('').tone).toBeUndefined();
});
