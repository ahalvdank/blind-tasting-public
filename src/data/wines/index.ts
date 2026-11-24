import sancerre from './sancerre.json';
import rioja from './rioja-gran-reserva.json';
import champagne from './champagne-nv.json';
import tawny from './tawny-10.json';
import type { WineProfile } from '../types';

export const WINES = [sancerre, rioja, champagne, tawny] as WineProfile[];

export function wineProfile(id: string): WineProfile {
  const w = WINES.find((x) => x.id === id);
  if (!w) throw new Error(`unknown wine: ${id}`);
  return w;
}

export function allowedAges(p: WineProfile, nowYear: number): { vintage: number | 'NV'; age: number }[] {
  const out: { vintage: number | 'NV'; age: number }[] = [];
  if ('range' in p.vintage) for (let v = p.vintage.range[0]; v <= p.vintage.range[1]; v++) out.push({ vintage: v, age: nowYear - v });
  else for (let a = p.vintage.apparentAge[0]; a <= p.vintage.apparentAge[1]; a++) out.push({ vintage: 'NV', age: a });
  return out;
}
