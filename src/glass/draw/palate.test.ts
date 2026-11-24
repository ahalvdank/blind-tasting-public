import { drawPalateFrame, TRAIL_MS } from './palate';
import type { PalateParams } from '../cues';

/** Records every canvas call; gradients are stubs so fills can be set from them. */
function fakeContext() {
  const calls: string[] = [];
  const styles: string[] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get: (_t, key: string) => {
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => { calls.push(key); return { addColorStop: () => {} }; };
      return () => { calls.push(key); };
    },
    set: (_t, key: string, value) => { if (key === 'fillStyle' || key === 'strokeStyle') styles.push(String(value)); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, styles };
}
const none: PalateParams = { droplets: 0, dropletSize: 0, grain: 0, grainSize: 0, dryHaze: 0, trail: 0, dragLag: 1,
  heatWaves: 0, heatAmp: 0, heatAlpha: 0, glints: 0, glintSize: 0, fizz: 0, fadeMs: 3000 };

test('the tongue is a filled shape with a centre groove', () => {
  const { ctx, calls } = fakeContext();
  drawPalateFrame(ctx, none, 200, 120, 1);
  expect(calls).toContain('bezierCurveTo');
  expect(calls).toContain('fill');
});

test('tannin draws one fleck per grain, and no tannin draws none', () => {
  const tannic = fakeContext();
  drawPalateFrame(tannic.ctx, { ...none, grain: 25, grainSize: 2, dryHaze: 0.3 }, 200, 120, 1);
  expect(tannic.calls.filter((c) => c === 'ellipse')).toHaveLength(25);
  const smooth = fakeContext();
  drawPalateFrame(smooth.ctx, none, 200, 120, 1);
  expect(smooth.calls).not.toContain('ellipse');
});

test('a tannic drag leaves a scraped trail that fades; a wine with no tannin leaves none', () => {
  const trail = [{ x: 0.4, y: 0.5, ageMs: TRAIL_MS * 0.9 }, { x: 0.45, y: 0.5, ageMs: 200 }, { x: 0.5, y: 0.5, ageMs: 0 }];
  const tannic = fakeContext();
  drawPalateFrame(tannic.ctx, { ...none, trail: 0.6 }, 200, 120, 1, undefined, { trail });
  const streaks = tannic.styles.filter((s) => s.startsWith('rgba(246, 232, 226'));
  expect(streaks).toHaveLength(2);
  expect(streaks[1]).toBe('rgba(246, 232, 226, 0.6)');
  const smooth = fakeContext();
  drawPalateFrame(smooth.ctx, none, 200, 120, 1, undefined, { trail });
  expect(smooth.styles.some((s) => s.startsWith('rgba(246, 232, 226'))).toBe(false);
});

test('the marker is drawn even for a no-tannin wine', () => {
  const { ctx, styles } = fakeContext();
  drawPalateFrame(ctx, none, 200, 120, 1, { x: 0.5, y: 0.5 });
  expect(styles).toContain('#5b3039');
});

test('nothing is drawn once the cue has faded', () => {
  const { ctx, calls } = fakeContext();
  drawPalateFrame(ctx, { ...none, grain: 10 }, 200, 120, 0);
  expect(calls).toEqual([]);
});
