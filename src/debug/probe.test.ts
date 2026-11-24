import { activeProbe, createGapLogger } from './probe';
import { createEventLog } from './eventLog';

test('a probe is on only when the link names a known one', () => {
  expect(activeProbe('?probe=glass-hidden')).toBe('glass-hidden');
  expect(activeProbe('?debug=1&probe=tongue-1x')).toBe('tongue-1x');
  expect(activeProbe('?probe=everything')).toBeNull();
  expect(activeProbe('')).toBeNull();
});

test('frame gaps are logged when long, and at most once a second', () => {
  const log = createEventLog();
  const gap = createGapLogger('glass', 100, log);
  gap(80, 1000);
  gap(160, 1100, { dragging: true });
  gap(300, 1500);
  gap(200, 2200);
  expect(log.entries().map((e) => [e.msg, e.data])).toEqual([
    ['glass-gap', { ms: 160, dragging: true }],
    ['glass-gap', { ms: 200 }],
  ]);
});
