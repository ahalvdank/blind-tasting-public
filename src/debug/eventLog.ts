export type LogKind = 'permission' | 'calibration' | 'gesture' | 'reveal' | 'fps' | 'error' | 'warn' | 'cue' | 'info';
export interface LogEntry { t: number; kind: LogKind; msg: string; data?: unknown }
export interface EventLog { add(kind: LogKind, msg: string, data?: unknown): void; entries(): LogEntry[]; clear(): void; toJSON(): string }
export function createEventLog(capacity = 2000, now: () => number = () => Date.now()): EventLog {
  let buf: LogEntry[] = [];
  return {
    add(kind, msg, data) { buf.push({ t: now(), kind, msg, data }); if (buf.length > capacity) buf = buf.slice(buf.length - capacity); if (kind === 'warn' || kind === 'error') console.warn(`[${kind}] ${msg}`, data ?? ''); },
    entries: () => [...buf],
    clear() { buf = []; },
    toJSON: () => JSON.stringify(buf),
  };
}
export const log = createEventLog();
export function installErrorCapture(target: Pick<Window, 'addEventListener' | 'removeEventListener'>, l: EventLog = log) {
  const onError = (e: Event) => l.add('error', (e as ErrorEvent).message || 'Unknown error');
  const onRejection = (e: Event) => {
    const reason = (e as Event & { reason?: unknown }).reason;
    l.add('error', `Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => { target.removeEventListener('error', onError); target.removeEventListener('unhandledrejection', onRejection); };
}
