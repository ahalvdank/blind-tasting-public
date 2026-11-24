import { createGestureEngine, type GestureEvent } from './engine';
import { synthSwirl, synthShake, synthNose, synthSip, synthWalk, synthStill, synthTilt, concat } from '../sensors/synthetic';
import type { SensorFrame } from '../sensors/frame';

const run = (frames: SensorFrame[]) => {
  const e = createGestureEngine();
  const events: GestureEvent[] = [];
  for (const f of frames) events.push(...e.push(f));
  return { events, live: e.live() };
};
const count = (evs: GestureEvent[], type: GestureEvent['type']) => evs.filter((x) => x.type === type).length;

describe.each([60, 30])('at %i Hz (Review Focus 3)', (hz) => {
  test('one swirl bout = one swirl event', () => expect(count(run(synthSwirl({ hz })).events, 'swirl')).toBe(1));
  test('one nose gesture = one sniff', () => expect(count(run(concat(synthStill(300, { hz }), synthNose({ hz }))).events, 'sniff')).toBe(1));
  test('tip back and hold = one sip, even held for 3 s', () => {
    expect(count(run(synthSip({ hz })).events, 'sip')).toBe(1);
    expect(count(run(synthSip({ hz, holdMs: 3000 })).events, 'sip')).toBe(1);
  });
});
test('a shake is not a swirl', () => expect(count(run(synthShake()).events, 'swirl')).toBe(0));
test('1.5 turns is not enough', () => expect(count(run(synthSwirl({ turns: 1.5 })).events, 'swirl')).toBe(0));
test('two bouts separated by stillness = two swirls', () => expect(count(run(concat(synthSwirl(), synthSwirl())).events, 'swirl')).toBe(2));
test('swirl then straight to the nose counts both', () => {
  const r = run(concat(synthSwirl({ tailMs: 0 }), synthNose()));
  expect(count(r.events, 'swirl')).toBe(1);
  expect(count(r.events, 'sniff')).toBe(1);
});
test('a sip below 50 degrees does not count', () => expect(count(run(synthSip({ angleRad: (40 * Math.PI) / 180 })).events, 'sip')).toBe(0));
test('two separate sips = two events', () => expect(count(run(concat(synthSip(), synthSip())).events, 'sip')).toBe(2));
test('walking around fires nothing', () => {
  for (const seed of [1, 2, 3]) expect(run(synthWalk({ seed })).events).toEqual([]);
});
test('Review Focus 2: a >250 ms gap resets partial state', () => {
  const a = synthSwirl({ turns: 1.2, tailMs: 0 });
  const b = synthSwirl({ turns: 1.2, t0: a[a.length - 1]!.t + 1000 });
  expect(count(run([...a, ...b]).events, 'swirl')).toBe(0);
});
test('switching input source after an older timestamp keeps live tilt finite', () => {
  const e = createGestureEngine();
  const upright = synthStill(100)[0]!;
  e.push({ ...upright, source: 'manual', t: 1_000_000 });
  const events = e.push({ ...upright, source: 'sensor', t: 100 });
  expect(events).toEqual([]);
  expect(Number.isFinite(e.live().rollRad)).toBe(true);
  expect(Number.isFinite(e.live().pitchRad)).toBe(true);
});
test('events carry their source; live tilt follows the phone', () => {
  const r = run(concat(synthTilt(0, 0.5, 200, { source: 'replay' }), synthStill(600, { roll: 0.5, source: 'replay' }), synthSwirl({ source: 'replay' })));
  expect(r.events[0]!.source).toBe('replay');
  expect(r.live.rollRad).toBeCloseTo(0, 1); // the swirl trace ends upright
});
test('debug state explains what each detector is waiting for', () => {
  const live = run(synthStill(100)).live.debug;
  expect(live).toMatchObject({ swirlState: 'idle', nose: 'idle', sipState: 'idle' });
  expect(String(live.swirlReason)).toContain('turns');
  expect(String(live.noseReason)).toContain('push');
  expect(String(live.sipReason)).toContain('tilt');
});

// The zero point is the calibrated pose (Andrew, 2026-09-29), so "upright enough to sniff" is measured from it.
test('a nose gesture made at the calibrated reading angle counts', () => {
  const lean = 55 * Math.PI / 180, g = 9.81;
  const leaned = { x: 0, y: Math.cos(lean) * g, z: Math.sin(lean) * g };
  const nose = synthNose().map((f) => ({ ...f, up: leaned }));
  const calibrated = createGestureEngine();
  calibrated.setCalibration({ ref: { x: 0, y: Math.cos(lean), z: Math.sin(lean) }, inverted: false });
  expect(count(nose.flatMap((f) => calibrated.push(f)), 'sniff')).toBe(1);
  expect(count(run(nose).events, 'sniff')).toBe(0); // measured from vertical, the same gesture is too far back
});
