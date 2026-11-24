import { FAULTS } from '../data/faults';
import { WINES } from '../data/wines';
import type { Mode } from '../round/types';

export interface AppParams { manual: boolean; debug: boolean; wine?: string; seed?: number; mode?: Mode; replay?: string; preview?: string; tone?: 'none' | 'agx' | 'neutral' | 'aces';
  /** `?fault=<id>` forces a fault, `?fault=none` a healthy wine; absent, the seed decides. */
  fault?: string | null }

export function parseParams(search: string): AppParams {
  const q = new URLSearchParams(search);
  const wine = q.get('wine') ?? undefined;
  const rawSeed = q.get('seed');
  const seed = rawSeed !== null && /^\d+$/.test(rawSeed) ? Number(rawSeed) : undefined;
  const mode = q.get('mode');
  const fault = q.get('fault');
  return {
    manual: q.get('manual') === '1', debug: q.get('debug') === '1',
    wine: WINES.some((w) => w.id === wine) ? wine : undefined,
    seed: seed !== undefined && Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff ? seed : undefined,
    mode: mode === 'practice' || mode === 'exam' ? mode : undefined,
    replay: q.get('replay') ?? undefined, preview: q.get('preview') ?? undefined,
    tone: (['none', 'agx', 'neutral', 'aces'] as const).find((t) => t === q.get('tone')),
    fault: fault === 'none' ? null : FAULTS.some((f) => f.id === fault) ? fault! : undefined,
  };
}
