import type { Prevalence, Stage } from '../data/types';
import type { RoundAnswers } from '../scoring/types';
import type { InputSource } from '../sensors/frame';
export type Mode = 'practice' | 'exam';
export type View = 'glass' | 'sheet';
export type RevealStep = 0 | 1 | 2 | 3; // hidden, generic (blurred cluster), specific (sharp), muted
export interface AromaReveal { descriptor: string; stage: Stage; prevalence: Prevalence; threshold: number; genericCap: boolean; wait: number; step: RevealStep }
export interface RevealLogEntry { t: number; kind: 'swirl' | 'sniff' | 'sip'; source: InputSource }
export interface RoundState {
  v: 1; id: string; mode: Mode; wineId: string; seed: number; nowYear: number;
  /** Absent: the seed draws the fault. `null` forces a healthy wine (the tutorial); an id forces that fault. */
  fault?: string | null;
  phase: 'tasting' | 'submitted'; submitReason?: 'user' | 'timeout';
  view: View; swirls: number; sniffs: number; sips: number; lastSipAt?: number;
  aromas: AromaReveal[]; answers: RoundAnswers;
  startedAt: number; deadline?: number; submittedAt?: number;
  reveals: RevealLogEntry[];
}
export type RoundAction =
  | { type: 'swirl' | 'sniff' | 'sip'; t: number; source: InputSource }
  | { type: 'answer'; patch: Partial<RoundAnswers> }
  | { type: 'view'; view: View }
  | { type: 'submit'; t: number; reason: 'user' | 'timeout' };
