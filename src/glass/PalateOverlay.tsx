import { useEffect, useRef } from 'react';
import type { WineInstance } from '../data/types';
import { palateParams } from './cues';
import { drawPalateFrame, TRAIL_MS } from './draw/palate';
import { log } from '../debug/eventLog';
import { activeProbe, createGapLogger } from '../debug/probe';

export function palateStrength(elapsed: number, fadeMs: number): number {
  if (elapsed < 0) return 0;
  if (elapsed < 1000) return elapsed / 1000;
  if (elapsed < 3000) return 1;
  return Math.max(0, 1 - (elapsed - 3000) / fadeMs);
}

const FRAME_MS_60HZ = 1000 / 60;
/** CSS height of the tongue over the glass; raised from 170 (Andrew, 2026-10-01: could be a bit bigger). */
const TONGUE_HEIGHT = 210;
/** `factor` is the fraction closed per 60 Hz frame; scaling by elapsed time keeps the lag equal on 120 Hz displays. */
export const dragStep = (current: number, target: number, factor: number, elapsedMs = FRAME_MS_60HZ) =>
  current + (target - current) * (1 - (1 - factor) ** (elapsedMs / FRAME_MS_60HZ));

export function PalateOverlay({ inst, sipAt, now, onDrag }: { inst: WineInstance; sipAt?: number; now: () => number; onDrag?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef(onDrag);
  dragRef.current = onDrag;
  const sip = useRef(sipAt);
  sip.current = sipAt;
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const cue = palateParams(inst.structure);
    let frame = 0;
    let targetX = 0.5, targetY = 0.55, markerX = 0.5, markerY = 0.55;
    let activePointer: number | null = null;
    let releasedAt: number | null = null;
    let lastDraw = 0;
    let trail: { x: number; y: number; t: number }[] = []; // where the marker has scraped, in canvas fractions
    const probe = activeProbe();
    const logGap = createGapLogger('palate');
    let glassHidden = false;
    const updateTarget = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = Math.max(0.3, Math.min(0.7, (event.clientX - rect.left) / rect.width));
      targetY = Math.max(0.2, Math.min(0.85, (event.clientY - rect.top) / rect.height));
    };
    const onPointerDown = (event: PointerEvent) => {
      if (sip.current === undefined || palateStrength(now() - sip.current, cue.fadeMs) <= 0) return;
      event.preventDefault();
      activePointer = event.pointerId;
      releasedAt = null;
      trail = [];
      el.setPointerCapture(event.pointerId);
      updateTarget(event);
      log.add('info', 'palate-drag');
      dragRef.current?.();
    };
    const onPointerMove = (event: PointerEvent) => { if (activePointer === event.pointerId) updateTarget(event); };
    const endPointer = (event: PointerEvent) => {
      if (activePointer !== event.pointerId) return;
      updateTarget(event);
      activePointer = null;
      releasedAt = now();
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
    };
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);
    const draw = (time: number) => {
      const gapMs = lastDraw ? time - lastDraw : 0;
      const elapsedMs = lastDraw ? Math.min(100, gapMs) : FRAME_MS_60HZ;
      lastDraw = time;
      const w = el.clientWidth || 300, h = el.clientHeight || TONGUE_HEIGHT;
      const dpr = probe === 'tongue-1x' ? 1 : window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        if (el.width) log.add('info', 'palate-resize', { from: [el.width, el.height], to: [Math.round(w * dpr), Math.round(h * dpr)] });
        el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const elapsed = sip.current === undefined ? -1 : now() - sip.current;
      const baseStrength = palateStrength(elapsed, cue.fadeMs);
      const tail = releasedAt === null ? 0 : Math.max(0, 1 - (now() - releasedAt) / 300);
      const strength = Math.max(baseStrength, activePointer === null ? tail : 0.75);
      el.style.pointerEvents = baseStrength > 0 || activePointer !== null ? 'auto' : 'none';
      el.style.touchAction = baseStrength > 0 || activePointer !== null ? 'none' : 'auto';
      el.dataset.dragging = String(activePointer !== null);
      if (baseStrength > 0 || activePointer !== null) logGap(gapMs, time, { dragging: activePointer !== null });
      const tongueUp = baseStrength > 0 || activePointer !== null;
      if (probe === 'glass-hidden' && tongueUp !== glassHidden) {
        glassHidden = tongueUp;
        const glass = el.parentElement?.querySelector<HTMLCanvasElement>('canvas.glass-canvas');
        if (glass) glass.style.visibility = tongueUp ? 'hidden' : '';
      }
      if (strength > 0) {
        markerX = dragStep(markerX, targetX, cue.dragLag, elapsedMs);
        markerY = dragStep(markerY, targetY, cue.dragLag, elapsedMs);
        el.dataset.markerX = String(markerX);
        el.dataset.markerY = String(markerY);
        if (activePointer !== null) trail.push({ x: markerX, y: markerY, t: time });
        trail = trail.filter((p) => time - p.t < TRAIL_MS);
        drawPalateFrame(ctx, cue, w, h, strength, { x: markerX, y: markerY },
          { timeMs: time, trail: trail.map((p) => ({ x: p.x, y: p.y, ageMs: time - p.t })) });
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', endPointer);
      el.removeEventListener('pointercancel', endPointer);
    };
  }, [inst, now]);
  return <canvas ref={canvas} className="palate-overlay" role="img" aria-label="Tongue: drag across it during a sip" style={{ display: 'block', width: '100%', height: TONGUE_HEIGHT }} />;
}
