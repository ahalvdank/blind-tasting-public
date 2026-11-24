import type { EventLog } from '../debug/eventLog';
export interface KV { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void }
export function memoryKV(): KV {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
}
export function localKV(storage: Storage | undefined, log: EventLog, onFailure?: () => void): KV {
  const guard = <T>(what: string, fn: () => T, fallback: T): T => {
    try { return storage ? fn() : fallback; } catch (err) {
      log.add('warn', `localStorage ${what} failed`, String(err));
      onFailure?.();
      return fallback;
    }
  };
  return {
    get: (k) => guard('get', () => storage!.getItem(k), null),
    set: (k, v) => guard('set', () => storage!.setItem(k, v), undefined),
    remove: (k) => guard('remove', () => storage!.removeItem(k), undefined),
  };
}
