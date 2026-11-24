// bus.ts
import type { SensorFrame } from './frame';
export interface FrameBus { publish(f: SensorFrame): void; subscribe(fn: (f: SensorFrame) => void): () => void }
export function createBus(): FrameBus {
  const subs = new Set<(f: SensorFrame) => void>();
  return {
    publish: (f) => { for (const s of subs) s(f); },
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };
}
