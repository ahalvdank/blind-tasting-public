import type { Player } from '../sensors/manual';
import type { SensorFrame } from '../sensors/frame';
import { synthNose, synthSip, synthSwirl, synthWalk } from '../sensors/synthetic';
import type { Trace } from './recorder';

export const SYNTHETIC_TRACES = {
  'synthetic-swirl': () => synthSwirl(),
  'synthetic-nose': () => synthNose(),
  'synthetic-sip': () => synthSip(),
  'synthetic-walk': () => synthWalk(),
};

function validFrame(f: unknown): f is SensorFrame {
  const x = f as SensorFrame;
  return !!x && Number.isFinite(x.t) && !!x.up && !!x.accel
    && ['x', 'y', 'z'].every((axis) => Number.isFinite(x.up[axis as keyof typeof x.up]) && Number.isFinite(x.accel[axis as keyof typeof x.accel]));
}

export async function loadTrace(name: string, fetchFn: typeof fetch): Promise<Trace> {
  if (name in SYNTHETIC_TRACES) {
    const frames = SYNTHETIC_TRACES[name as keyof typeof SYNTHETIC_TRACES]();
    return { v: 1, runtime: 'desktop', userAgent: 'synthetic', startedAt: 0, segments: [], frames };
  }
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error('invalid trace name');
  const response = await fetchFn(`/fixtures/${name}.json`);
  if (!response.ok) throw new Error(`trace fetch failed: ${response.status}`);
  const trace = await response.json() as Trace;
  if (trace?.v !== 1 || !Array.isArray(trace.frames) || !trace.frames.every(validFrame) || !Array.isArray(trace.segments)) {
    throw new Error('trace schema invalid');
  }
  return trace;
}

export const replayTrace = (trace: Trace, player: Player): Promise<void> =>
  player.play(trace.frames.map((f) => ({ ...f, source: 'replay' })));
