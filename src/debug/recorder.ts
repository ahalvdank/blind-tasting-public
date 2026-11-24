import type { Runtime } from '../sensors/runtime';
import type { FrameBus } from '../sensors/bus';
import type { SensorFrame } from '../sensors/frame';

export type TraceLabel = 'swirl' | 'nose' | 'sip' | 'walking' | 'handling-sheet' | 'other';
export interface Trace {
  v: 1; runtime: Runtime; userAgent: string; startedAt: number;
  segments: { label: TraceLabel; fromT: number; toT?: number }[]; frames: SensorFrame[];
}
export interface Recorder { start(): void; mark(label: TraceLabel): void; stop(): Trace | null; recording(): boolean }

export function createRecorder(bus: FrameBus, meta: { runtime: Runtime; userAgent: string }, now: () => number, maxFrames = 36_000): Recorder {
  let trace: Trace | null = null;
  let off: (() => void) | undefined;
  return {
    recording: () => off !== undefined,
    start() {
      off?.();
      trace = { v: 1, ...meta, startedAt: now(), segments: [], frames: [] };
      off = bus.subscribe((f) => { if (trace && trace.frames.length < maxFrames) trace.frames.push({ ...f }); });
    },
    mark(label) {
      if (!trace || !off) return;
      const t = now();
      const open = trace.segments.at(-1);
      if (open && open.toT === undefined) open.toT = t;
      trace.segments.push({ label, fromT: t });
    },
    stop() {
      if (!trace || !off) return null;
      off(); off = undefined;
      const open = trace.segments.at(-1);
      if (open && open.toT === undefined) open.toT = now();
      const finished = trace; trace = null;
      return finished;
    },
  };
}

export async function exportFile(name: string, json: string, env: { nav: Navigator; doc: Document; url: typeof URL }): Promise<'shared' | 'downloaded'> {
  const file = new File([json], name, { type: 'application/json' });
  try {
    if (env.nav.canShare?.({ files: [file] })) {
      await env.nav.share({ files: [file], title: name });
      return 'shared';
    }
  } catch { /* Save locally if the share sheet is unavailable or dismissed. */ }
  const href = env.url.createObjectURL(file);
  const link = env.doc.createElement('a');
  link.href = href; link.download = name;
  env.doc.body.appendChild(link); link.click(); link.remove();
  env.url.revokeObjectURL(href);
  return 'downloaded';
}
