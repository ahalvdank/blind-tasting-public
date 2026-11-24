import { createEventLog, installErrorCapture } from './eventLog';
test('ring buffer keeps the newest entries', () => {
  const l = createEventLog(3, () => 1);
  for (const i of [1, 2, 3, 4]) l.add('info', `m${i}`);
  expect(l.entries().map((e) => e.msg)).toEqual(['m2', 'm3', 'm4']);
  expect(JSON.parse(l.toJSON())).toHaveLength(3);
});
test('uncaught errors and rejections are captured', () => {
  const l = createEventLog();
  const off = installErrorCapture(window, l);
  window.dispatchEvent(new ErrorEvent('error', { message: 'boom' }));
  const ev = new Event('unhandledrejection') as Event & { reason?: unknown };
  ev.reason = new Error('nope');
  window.dispatchEvent(ev);
  off();
  expect(l.entries().map((e) => [e.kind, e.msg])).toEqual([['error', 'boom'], ['error', 'Unhandled rejection: nope']]);
});
