// synthetic.ts
import { mulberry32 } from '../lib/rng';
import type { InputSource, SensorFrame, Vec3 } from './frame';
export const G = 9.81;
export interface SynthOpts { hz?: number; t0?: number; source?: InputSource }
const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

export function upFor(rollRad: number, pitchRad = 0): Vec3 {
  return { x: -Math.sin(rollRad) * Math.cos(pitchRad) * G, y: Math.cos(rollRad) * Math.cos(pitchRad) * G, z: -Math.sin(pitchRad) * G };
}
function gen(ms: number, o: SynthOpts, at: (sec: number) => { up: Vec3; accel: Vec3 }): SensorFrame[] {
  const hz = o.hz ?? 60, n = Math.round((ms * hz) / 1000), dt = 1000 / hz, t0 = o.t0 ?? 0;
  return Array.from({ length: n }, (_, i) => ({ t: t0 + i * dt, ...at((i * dt) / 1000), source: o.source ?? 'manual' }));
}
export const synthStill = (ms: number, o: SynthOpts & { roll?: number; pitch?: number } = {}) =>
  gen(ms, o, () => ({ up: upFor(o.roll ?? 0, o.pitch ?? 0), accel: ZERO }));
export const synthTilt = (from: number, to: number, ms: number, o: SynthOpts = {}) =>
  gen(ms, o, (s) => ({ up: upFor(from + (to - from) * Math.min(1, (s * 1000) / ms)), accel: ZERO }));
export function synthSwirl(o: SynthOpts & { turns?: number; revPerSec?: number; amp?: number; tailMs?: number } = {}) {
  const turns = o.turns ?? 2.5, rev = o.revPerSec ?? 2, amp = o.amp ?? 2.5;
  const ms = (turns / rev) * 1000;
  const spin = gen(ms, o, (s) => ({ up: upFor(0), accel: { x: amp * Math.cos(2 * Math.PI * rev * s), y: 0, z: amp * Math.sin(2 * Math.PI * rev * s) } }));
  return concat(spin, synthStill(o.tailMs ?? 1000, o)); // the bout event fires ~600 ms after rotation stops
}
export const synthShake = (o: SynthOpts & { ms?: number; hz2?: number; amp?: number } = {}) =>
  gen(o.ms ?? 1500, o, (s) => ({ up: upFor(0), accel: { x: (o.amp ?? 3) * Math.sin(2 * Math.PI * (o.hz2 ?? 3) * s), y: 0, z: 0 } }));
export function synthNose(o: SynthOpts & { push?: number; pushMs?: number; coastMs?: number; brakeMs?: number; holdMs?: number } = {}) {
  const a = o.push ?? 3;
  const seg = (ms: number, z: number) => gen(ms, o, () => ({ up: upFor(0), accel: { x: 0, y: 0, z } }));
  return concat(seg(o.pushMs ?? 200, a), seg(o.coastMs ?? 150, 0), seg(o.brakeMs ?? 200, -a), synthStill(o.holdMs ?? 800, o));
}
export function synthSip(o: SynthOpts & { angleRad?: number; rampMs?: number; holdMs?: number } = {}) {
  const ang = o.angleRad ?? (70 * Math.PI) / 180, ramp = o.rampMs ?? 500;
  const pose = (p: number) => ({ up: upFor(0, p), accel: ZERO });
  return concat(
    gen(ramp, o, (s) => pose(ang * Math.min(1, (s * 1000) / ramp))),
    gen(o.holdMs ?? 1000, o, () => pose(ang)),
    gen(ramp, o, (s) => pose(ang * (1 - Math.min(1, (s * 1000) / ramp)))),
    synthStill(300, o),
  );
}
export function synthWalk(o: SynthOpts & { ms?: number; seed?: number } = {}) {
  const r = mulberry32(o.seed ?? 1);
  return gen(o.ms ?? 4000, o, (s) => ({
    up: upFor(Math.sin(2 * Math.PI * 1 * s) * 0.05),
    accel: { x: (r() - 0.5) * 0.8, y: 1.5 * Math.sin(2 * Math.PI * 2 * s), z: (r() - 0.5) * 0.8 },
  }));
}
export function concat(...traces: SensorFrame[][]): SensorFrame[] {
  const out: SensorFrame[] = [];
  for (const tr of traces) {
    if (tr.length === 0) continue;
    const dt = tr.length > 1 ? tr[1]!.t - tr[0]!.t : 1000 / 60;
    const base = out.length ? out[out.length - 1]!.t + dt - tr[0]!.t : 0;
    for (const f of tr) out.push({ ...f, t: f.t + base });
  }
  return out;
}
