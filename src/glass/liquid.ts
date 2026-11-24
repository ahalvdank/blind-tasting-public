export interface LiquidState {
  surfaceRoll: number;
  surfacePitch: number;
  waveAmp: number;
  phase: number;
  velocity: number;
}

export interface LiquidInput {
  roll: number;
  pitch: number;
  swirlVector: { x: number; y: number };
  swirlActive: boolean;
  bodyPos: number;
}

export const IDLE_LIQUID: LiquidState = {
  surfaceRoll: 0, surfacePitch: 0, waveAmp: 0, phase: 0, velocity: 0,
};

const TAU = 2 * Math.PI;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: number) => Number.isFinite(value) ? value : 0;
const wrap = (angle: number) => ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;

/** One bounded animation step. Angles are radians; swirlVector is horizontal acceleration. */
export function liquidStep(state: LiquidState, input: LiquidInput, dtSec: number): LiquidState {
  const dt = clamp(finite(dtSec), 0, 0.05);
  if (dt === 0) return state;

  const body = clamp(finite(input.bodyPos) / 6, 0, 1);
  const x = finite(input.swirlVector.x);
  const y = finite(input.swirlVector.y);
  const magnitude = Math.hypot(x, y);
  const drive = input.swirlActive ? clamp((magnitude - 0.25) / 3, 0, 1) : 0;
  // Released, the slosh fades over a second or two (longer for fuller wines) while the wine keeps circling.
  const amplitudeTau = drive > state.waveAmp ? 0.38 + 0.25 * body : 0.9 + 1.4 * body;
  const waveAmp = clamp(state.waveAmp + (drive - state.waveAmp) * (1 - Math.exp(-dt / amplitudeTau)), 0, 1);

  let velocity: number;
  if (input.swirlActive && magnitude > 0.25) {
    const direction = Math.atan2(y, x);
    const targetVelocity = clamp(wrap(direction - state.phase) / dt, -12, 12);
    velocity = clamp(state.velocity + (targetVelocity - state.velocity) * (1 - Math.exp(-dt / 0.075)), -12, 12);
  } else {
    // Momentum: the orbit keeps its speed after the hand stops and slows only gradually (Andrew, 2026-09-29).
    velocity = state.velocity * Math.exp(-dt / (2 + body));
  }
  const phase = wrap(state.phase + velocity * dt);

  // The glass tilts while the liquid tends toward horizontal; the orbit throws the wine up the wall on one side
  // (about 24 degrees at full drive), still well inside every bowl.
  const orbit = 0.42 * waveAmp;
  const targetRoll = clamp(finite(input.roll) + orbit * Math.cos(phase), -1.25, 1.25);
  const targetPitch = clamp(finite(input.pitch) + orbit * Math.sin(phase), -1.25, 1.25);
  const follow = 1 - Math.exp(-dt / (0.085 + 0.11 * body));
  const surfaceRoll = clamp(state.surfaceRoll + (targetRoll - state.surfaceRoll) * follow, -1.25, 1.25);
  const surfacePitch = clamp(state.surfacePitch + (targetPitch - state.surfacePitch) * follow, -1.25, 1.25);

  return { surfaceRoll, surfacePitch, waveAmp, phase, velocity };
}
