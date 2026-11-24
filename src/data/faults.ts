import raw from './faults.json';
import { TAXONOMY } from './taxonomy';
import type { AromaList, WineProfile } from './types';

/**
 * A fault's id is its taxonomy category in the Faults family, and its aromas are that category's descriptors on the
 * wine's list. So brett, which is on the red list only, can never reach a white. `hueShift` moves the color browner,
 * in hue levels.
 */
export interface Fault { id: string; name: string; hueShift?: number }

/** Chance a round's wine is faulted. 0.08 is a testing value; lower it before wider use (spec §16). */
export const FAULT_RATE: number = raw.rate;
export const FAULTS = raw.faults as Fault[];

export function fault(id: string): Fault {
  const f = FAULTS.find((x) => x.id === id);
  if (!f) throw new Error(`unknown fault: ${id}`);
  return f;
}

export function faultAromas(id: string, list: AromaList): string[] {
  return TAXONOMY.descriptors
    .filter((d) => d.placements.some((p) => p.list === list && p.category === id))
    .map((d) => d.id);
}

/** The faults this wine can carry: its `faultsAllowed` (every fault when absent) that have aromas on its list. */
export function faultsFor(p: WineProfile): Fault[] {
  const list: AromaList = p.color === 'white' ? 'white' : 'red';
  return FAULTS.filter((f) => (p.faultsAllowed?.includes(f.id) ?? true) && faultAromas(f.id, list).length > 0);
}
