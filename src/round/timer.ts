import type { RoundState } from './types';
export const EXAM_MS = 360_000;
export const remainingMs = (s: RoundState, now: number) => (s.deadline === undefined ? undefined : Math.max(0, s.deadline - now));
export const shouldAutoSubmit = (s: RoundState, now: number) => s.phase === 'tasting' && s.deadline !== undefined && now >= s.deadline;
