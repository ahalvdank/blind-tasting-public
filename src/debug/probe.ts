import { log, type EventLog } from './eventLog';

/**
 * Diagnostics for the black flash Andrew sees on his iPhone when dragging fast across the tongue (2026-10-01),
 * which no desktop browser reproduces. Each probe, opened with `?probe=<name>`, switches off one suspect:
 * - `glass-hidden`: the WebGL glass is hidden while the tongue is up. If the flash goes, the glass's GPU canvas is
 *   involved.
 * - `tongue-1x`: the tongue canvas is drawn at 1x instead of the screen's 3x. If the flash goes, the tongue
 *   canvas's size is.
 * Remove once the cause is found and fixed.
 */
export type Probe = 'glass-hidden' | 'tongue-1x';
const PROBES: readonly Probe[] = ['glass-hidden', 'tongue-1x'];

export function activeProbe(search: string = typeof location === 'undefined' ? '' : location.search): Probe | null {
  const name = new URLSearchParams(search).get('probe');
  return PROBES.find((p) => p === name) ?? null;
}

/**
 * Logs a frame that arrived more than `limitMs` after the last one, at most once a second, so an exported log shows
 * whether the glass or the tongue stalled when the screen flashed.
 */
export function createGapLogger(source: string, limitMs = 100, target: EventLog = log) {
  let lastLogged = -Infinity;
  return (gapMs: number, now: number, data?: Record<string, unknown>) => {
    if (gapMs <= limitMs || now - lastLogged < 1000) return;
    lastLogged = now;
    target.add('info', `${source}-gap`, { ms: Math.round(gapMs), ...data });
  };
}
