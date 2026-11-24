import { IDLE_LIQUID, liquidStep } from './liquid';

const input = (bodyPos: number, x = 0, y = 0, swirlActive = false) => ({
  roll: 0, pitch: 0, swirlVector: { x, y }, swirlActive, bodyPos,
});

test('idle wine follows glass tilt without a persistent wave', () => {
  let state = IDLE_LIQUID;
  for (let i = 0; i < 90; i++) {
    state = liquidStep(state, { ...input(2), roll: 0.36, pitch: -0.2 }, 1 / 60);
  }
  expect(state.surfaceRoll).toBeCloseTo(0.36, 2);
  expect(state.surfacePitch).toBeCloseTo(-0.2, 2);
  expect(state.waveAmp).toBe(0);
  for (let i = 0; i < 90; i++) state = liquidStep(state, input(2), 1 / 60);
  expect(state.surfaceRoll).toBeCloseTo(0, 2);
  expect(state.surfacePitch).toBeCloseTo(0, 2);
});

test('measured circular acceleration builds an orbital wave, then release settles it', () => {
  let state = IDLE_LIQUID;
  for (let i = 0; i < 120; i++) {
    const phase = i * 2 * Math.PI / 60;
    state = liquidStep(state, input(1, 2 * Math.cos(phase), 2 * Math.sin(phase), true), 1 / 60);
  }
  expect(state.waveAmp).toBeGreaterThan(0.3);
  expect(Math.abs(state.velocity)).toBeGreaterThan(1);
  expect(Math.hypot(state.surfaceRoll, state.surfacePitch)).toBeGreaterThan(0.03);
  const drivenAmplitude = state.waveAmp;
  for (let i = 0; i < 240; i++) state = liquidStep(state, input(1), 1 / 60);
  expect(state.waveAmp).toBeLessThan(drivenAmplitude / 10);
  expect(Math.hypot(state.surfaceRoll, state.surfacePitch)).toBeLessThan(0.02);
});

test('lighter Sancerre settles more quickly than fuller Tawny on the same trace', () => {
  let light = IDLE_LIQUID;
  let full = IDLE_LIQUID;
  for (let i = 0; i < 90; i++) {
    const phase = i * 2 * Math.PI / 60;
    const vector = { x: 2 * Math.cos(phase), y: 2 * Math.sin(phase) };
    light = liquidStep(light, { ...input(1), swirlVector: vector, swirlActive: true }, 1 / 60);
    full = liquidStep(full, { ...input(6), swirlVector: vector, swirlActive: true }, 1 / 60);
  }
  for (let i = 0; i < 120; i++) {
    light = liquidStep(light, input(1), 1 / 60);
    full = liquidStep(full, input(6), 1 / 60);
  }
  expect(light.waveAmp).toBeLessThan(full.waveAmp);
  expect(light.waveAmp).toBeLessThan(0.15);
  expect(full.waveAmp).toBeGreaterThan(0.15);
});

test('background gaps are clamped and extreme inputs remain finite and bounded', () => {
  const aggressive = { ...input(3, 200, -200, true), roll: 4, pitch: -4 };
  expect(liquidStep(IDLE_LIQUID, aggressive, 5)).toEqual(liquidStep(IDLE_LIQUID, aggressive, 0.05));
  let state = IDLE_LIQUID;
  for (let i = 0; i < 600; i++) state = liquidStep(state, aggressive, 0.05);
  expect(state.waveAmp).toBeGreaterThan(0);
  expect(state.waveAmp).toBeLessThanOrEqual(1);
  expect(Math.abs(state.surfaceRoll)).toBeLessThanOrEqual(1.25);
  expect(Math.abs(state.surfacePitch)).toBeLessThanOrEqual(1.25);
  expect(Math.abs(state.velocity)).toBeLessThanOrEqual(12);
  expect(Object.values(state).every(Number.isFinite)).toBe(true);
  expect(liquidStep(state, aggressive, -1)).toEqual(state);
});

// Andrew, 2026-09-29: the wine should keep swirling after the hand stops, as a real glass does.
test.each([[1, 'light Sancerre'], [6, 'full Tawny']])('after the hand stops, %s-bodied wine (%s) keeps circling', (bodyPos) => {
  let state = IDLE_LIQUID;
  for (let i = 0; i < 120; i++) {
    const phase = i * 2 * Math.PI / 30; // two turns a second
    state = liquidStep(state, input(bodyPos, 2 * Math.cos(phase), 2 * Math.sin(phase), true), 1 / 60);
  }
  const drivenSpeed = Math.abs(state.velocity);
  let turned = 0;
  for (let i = 0; i < 90; i++) {
    state = liquidStep(state, input(bodyPos), 1 / 60);
    turned += Math.abs(state.velocity) / 60;
    if (i === 59) expect(Math.abs(state.velocity)).toBeGreaterThan(drivenSpeed * 0.55); // a second later
  }
  expect(turned).toBeGreaterThan(2 * Math.PI); // at least one more full turn in the next 1.5 s
  expect(state.waveAmp).toBeGreaterThan(0.08); // and still visibly up the wall while it does
});
