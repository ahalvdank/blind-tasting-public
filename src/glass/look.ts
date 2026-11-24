/** Ease the short color-inspection motion without overshoot or a jump on release. */
export function lookStep(progress: number, target: 0 | 1, dtSec: number): number {
  const current = Math.max(0, Math.min(1, progress));
  const dt = Math.max(0, dtSec);
  const next = current + (target - current) * (1 - Math.exp(-dt / 0.18));
  return Math.abs(next - target) < 0.004 ? target : next;
}
