import { toneFor } from './GlassScene';

test('reds get the filmic AgX curve and whites stay untoned, unless the link forces one for comparison', () => {
  expect(toneFor('red')).toBe('agx');
  expect(toneFor('white')).toBe('none');
  expect(toneFor('white', 'agx')).toBe('agx');
  expect(toneFor('red', 'none')).toBe('none');
});
