import type { PalateParams } from '../cues';

export interface TrailPoint { x: number; y: number; ageMs: number }
export interface PalateExtras { timeMs?: number; trail?: readonly TrailPoint[] }

/** How long a scraped trail stays visible behind the marker. */
export const TRAIL_MS = 700;

/** Stable pseudo-random numbers, so flecks and glints stay put from frame to frame. */
const rand = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

interface Tongue { cx: number; top: number; tip: number; half: number; len: number }
const tongueIn = (w: number, h: number): Tongue => {
  const top = h * 0.2, tip = h * 0.97;
  return { cx: w / 2, top, tip, half: Math.min(w * 0.3, h * 0.44), len: tip - top }; // longer than wide, like a tongue
};
/** A point on the tongue: u runs across (-1 left edge, 1 right edge), v from the back (0) to the tip (1). */
const at = (g: Tongue, u: number, v: number) => ({
  x: g.cx + u * g.half * 0.92 * (1 - 0.6 * v ** 2.2),
  y: g.top + v * g.len,
});

function tonguePath(ctx: CanvasRenderingContext2D, g: Tongue) {
  const { cx, top, tip, half, len } = g;
  ctx.beginPath();
  ctx.moveTo(cx - half, top + len * 0.08);
  ctx.bezierCurveTo(cx - half * 0.9, top - len * 0.06, cx + half * 0.9, top - len * 0.06, cx + half, top + len * 0.08);
  ctx.bezierCurveTo(cx + half * 1.08, top + len * 0.55, cx + half * 0.62, tip, cx, tip);
  ctx.bezierCurveTo(cx - half * 0.62, tip, cx - half * 1.08, top + len * 0.55, cx - half, top + len * 0.08);
  ctx.closePath();
}

/**
 * One frame of the tongue cue. Every mark is sized to read on a phone and scaled by its structure level
 * (see PalateParams): tannin as dark flecks, a dry haze and a pale scraped trail; acidity as droplets welling along
 * the edges; alcohol as heat rising off the back; sweetness as golden glints at the tip; bubbles as popping fizz.
 */
export function drawPalateFrame(ctx: CanvasRenderingContext2D, cue: PalateParams, w: number, h: number,
  strength: number, marker?: { x: number; y: number }, extras: PalateExtras = {}) {
  if (strength <= 0) return;
  const t = extras.timeMs ?? 0;
  const g = tongueIn(w, h);
  ctx.save();
  ctx.globalAlpha = strength;

  // Alcohol: heat rising off the back of the tongue.
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(232, 118, 66, ${cue.heatAlpha})`;
  for (let i = 0; i < cue.heatWaves; i++) {
    const x0 = g.cx + (i - (cue.heatWaves - 1) / 2) * g.half * 0.42;
    ctx.beginPath();
    for (let y = g.top; y >= h * 0.02; y -= 3) {
      const x = x0 + Math.sin(y * 0.16 + t * 0.004 + i * 1.9) * cue.heatAmp * 0.5;
      if (y === g.top) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const body = ctx.createRadialGradient(g.cx, g.top + g.len * 0.45, g.half * 0.1, g.cx, g.top + g.len * 0.45, g.half * 1.15);
  body.addColorStop(0, '#de9291');
  body.addColorStop(1, '#b25e68');
  ctx.fillStyle = body;
  tonguePath(ctx, g);
  ctx.fill();
  ctx.strokeStyle = 'rgba(118, 40, 52, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(g.cx, g.top + g.len * 0.1);
  ctx.lineTo(g.cx, g.top + g.len * 0.78);
  ctx.stroke();

  // Tannin: a dry, matte haze, then gritty flecks.
  if (cue.dryHaze > 0) {
    const haze = ctx.createRadialGradient(g.cx, g.top + g.len * 0.45, 0, g.cx, g.top + g.len * 0.45, g.half);
    haze.addColorStop(0, `rgba(238, 216, 208, ${cue.dryHaze})`);
    haze.addColorStop(1, 'rgba(238, 216, 208, 0)');
    ctx.fillStyle = haze;
    tonguePath(ctx, g);
    ctx.fill();
  }
  if (cue.grain > 0) {
    ctx.fillStyle = 'rgba(62, 24, 30, 0.78)';
    ctx.beginPath();
    for (let i = 0; i < cue.grain; i++) {
      const p = at(g, rand(i, 1) * 1.7 - 0.85, 0.1 + rand(i, 2) * 0.72);
      const size = cue.grainSize * (0.7 + rand(i, 3) * 0.6);
      ctx.moveTo(p.x + size * 0.6, p.y);
      ctx.ellipse(p.x, p.y, size * 0.6, size * 0.4, rand(i, 4) * Math.PI, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  // A dry streak scraped behind the marker: stronger the more tannic the wine.
  const trail = extras.trail ?? [];
  if (cue.trail > 0 && trail.length > 1) {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(5, cue.grainSize * 3);
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!, b = trail[i]!;
      ctx.strokeStyle = `rgba(246, 232, 226, ${cue.trail * Math.max(0, 1 - b.ageMs / TRAIL_MS)})`;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
  }

  // Acidity: saliva droplets welling along both edges.
  const rows = Math.max(1, Math.ceil(cue.droplets / 2));
  for (let i = 0; i < cue.droplets; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const p = at(g, side * 0.97, 0.1 + (rows > 1 ? row / (rows - 1) : 0.5) * 0.6);
    const r = cue.dropletSize * (1 + 0.15 * Math.sin(t * 0.005 + i));
    ctx.fillStyle = 'rgba(232, 243, 252, 0.88)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill();
  }

  // Sweetness: golden glints at the tip.
  for (let i = 0; i < cue.glints; i++) {
    const p = at(g, rand(i, 5) * 1.1 - 0.55, 0.74 + rand(i, 6) * 0.18);
    ctx.fillStyle = `rgba(255, 212, 104, ${0.6 + 0.4 * Math.sin(t * 0.006 + i * 1.7)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, cue.glintSize, 0, Math.PI * 2); ctx.fill();
  }

  // Bubbles: fizz popping all over the tongue.
  ctx.lineWidth = 1;
  for (let i = 0; i < cue.fizz; i++) {
    const phase = (t * 0.002 + rand(i, 7)) % 1;
    if (phase > 0.6) continue;
    const p = at(g, rand(i, 8) * 1.8 - 0.9, 0.08 + rand(i, 9) * 0.8);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * (1 - phase / 0.6)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + phase * 2.5, 0, Math.PI * 2); ctx.stroke();
  }

  if (marker) {
    ctx.fillStyle = 'rgba(91, 48, 57, 0.18)';
    ctx.strokeStyle = '#5b3039';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(w * marker.x, h * marker.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
