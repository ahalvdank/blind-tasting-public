import { useEffect, useRef, useState } from 'react';
import type { WineInstance } from '../data/types';
import type { EngineLive } from '../gestures/engine';
import { log } from '../debug/eventLog';
import { createGapLogger } from '../debug/probe';
import { createGlassScene, type GlassScene } from './render/GlassScene';
import { lookStep } from './look';

interface GlassCanvasProps {
  inst: WineInstance;
  getLive: () => EngineLive;
  swirlCount: number;
  mini?: boolean;
  lookProgress?: number;
  lookDrag?: number;
  onFps?: (fps: number) => void;
  onError?: (reason: string) => void;
  /** Called once per wine instance, after its first frame is on screen. */
  onReady?: () => void;
  /** A hidden glass keeps its scene (so showing it again is instant) but draws nothing. */
  paused?: boolean;
}

/** Same attributes three.js asks for, so probing first does not silently change them. */
const CONTEXT_ATTRIBUTES: WebGLContextAttributes = { antialias: true, alpha: false, powerPreference: 'high-performance' };
/** A frame gap longer than this (backgrounded tab, locked phone) restarts the fps sample instead of diluting it. */
const FPS_GAP_MS = 250;
const FPS_WINDOW_MS = 5000;
/** The mini glass is live but small: 30 fps shows its motion without the full glass's cost. */
const MINI_FRAME_MS = 33;

/**
 * WebKit frees a WebGL context's slot only when its canvas is garbage-collected (losing the context does not),
 * and warns then evicts once 16 are alive. Every sheet ⇄ glass switch and cue-check trial mounts a glass, so
 * canvases with live contexts are pooled and reused instead of created per mount.
 */
const canvasPool: HTMLCanvasElement[] = [];
const POOL_LIMIT = 4;
const withContext = new WeakSet<HTMLCanvasElement>();

function borrowCanvas(): HTMLCanvasElement {
  const el = canvasPool.pop() ?? document.createElement('canvas');
  el.className = 'glass-canvas';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Wine glass');
  el.dataset.renderer = 'webgl';
  el.style.visibility = 'hidden'; // until this scene's first frame: never show another wine's last frame
  return el;
}

function returnCanvas(el: HTMLCanvasElement) {
  el.remove();
  for (const key of Object.keys(el.dataset)) if (key !== 'renderer') delete el.dataset[key];
  const gl = withContext.has(el) ? el.getContext('webgl2') : null;
  if (gl && !gl.isContextLost() && canvasPool.length < POOL_LIMIT && !canvasPool.includes(el)) canvasPool.push(el);
}

export function GlassCanvas({ inst, getLive, swirlCount, mini = false, lookProgress = 0, lookDrag = 0, onFps, onError, onReady, paused = false }: GlassCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const liveRef = useRef(getLive);
  const fpsRef = useRef(onFps);
  const errorRef = useRef(onError);
  const readyRef = useRef(onReady);
  const miniRef = useRef(mini);
  const pausedRef = useRef(paused);
  const lookTargetRef = useRef<0 | 1>(lookProgress >= 0.5 ? 1 : 0);
  const lookDragRef = useRef(lookDrag);
  const swirlsRef = useRef(swirlCount);
  const [unavailable, setUnavailable] = useState(false);
  liveRef.current = getLive;
  fpsRef.current = onFps;
  errorRef.current = onError;
  readyRef.current = onReady;
  miniRef.current = mini;
  pausedRef.current = paused;
  lookTargetRef.current = lookProgress >= 0.5 ? 1 : 0;
  lookDragRef.current = lookDrag;
  swirlsRef.current = swirlCount;

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const el = borrowCanvas();
    container.prepend(el);
    let scene: GlassScene | undefined;
    let observer: ResizeObserver | undefined;
    let frame = 0;
    let generation = 0;
    let disposed = false;
    let pendingLoads = 0;
    let ready = false;
    let fpsStart = 0;
    let fpsFrames = 0;
    let swirlFrames = 0;
    let lastFrame = 0;
    let lastRendered = 0;
    let look = 0;
    // Swirls made while this glass is hidden (on the other view) are history here, not new legs.
    let knownSwirls = swirlsRef.current;
    let hiddenSwirls = 0;
    const logGap = createGapLogger(miniRef.current ? 'mini-glass' : 'glass');

    const stopScene = () => {
      generation++;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      observer = undefined;
      scene?.dispose();
      scene = undefined;
    };
    const fail = (reason: string) => {
      log.add('error', 'glass', reason);
      errorRef.current?.(reason);
      setUnavailable(true);
      ready = false;
      delete el.dataset.ready;
      el.style.visibility = 'hidden';
      stopScene();
    };
    const tick = (time: number) => {
      if (!scene || disposed) return;
      if (pausedRef.current) {
        hiddenSwirls += swirlsRef.current - knownSwirls;
        knownSwirls = swirlsRef.current;
        lastFrame = 0; // the hidden time is not a frame gap to animate across or to count in fps
        fpsStart = 0; fpsFrames = 0; swirlFrames = 0;
        frame = requestAnimationFrame(tick);
        return;
      }
      if (miniRef.current && lastRendered && time - lastRendered < MINI_FRAME_MS) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (lastFrame) logGap(time - lastFrame, time);
      if (lastFrame && time - lastFrame > FPS_GAP_MS) { fpsStart = 0; fpsFrames = 0; swirlFrames = 0; }
      const dt = lastFrame ? Math.min(0.05, (time - lastFrame) / 1000) : 1 / 60;
      lastFrame = time;
      lastRendered = time;
      look = lookStep(look, lookTargetRef.current, dt);
      el.dataset.lookProgress = look.toFixed(3).replace(/\.000$/, '');
      const live = liveRef.current();
      try {
        knownSwirls = swirlsRef.current;
        scene.render(live, time, look, lookDragRef.current, swirlsRef.current - hiddenSwirls);
      } catch (error) {
        fail(String(error));
        return;
      }
      if (!ready) {
        ready = true;
        el.dataset.ready = 'true';
        el.style.visibility = '';
        readyRef.current?.();
      }
      fpsFrames++;
      if (live.swirlActive) swirlFrames++;
      if (!fpsStart) fpsStart = time;
      if (time - fpsStart >= FPS_WINDOW_MS) {
        const fps = Math.round(fpsFrames * 1000 / (time - fpsStart));
        el.dataset.fps = String(fps);
        fpsRef.current?.(fps);
        log.add('fps', 'glass', { fps, view: miniRef.current ? 'mini' : 'full', swirlFraction: Math.round(100 * swirlFrames / fpsFrames) / 100 });
        fpsStart = time;
        fpsFrames = 0;
        swirlFrames = 0;
      }
      frame = requestAnimationFrame(tick);
    };
    const startScene = async () => {
      const current = ++generation;
      pendingLoads++;
      let created: GlassScene;
      try {
        if (!el.getContext('webgl2', CONTEXT_ATTRIBUTES)) throw new Error('WebGL2 unavailable');
        withContext.add(el);
        created = await createGlassScene(el, inst, fail);
      } catch (error) {
        pendingLoads--;
        if (disposed) { if (pendingLoads === 0) returnCanvas(el); }
        else if (current === generation) fail(String(error));
        return;
      }
      pendingLoads--;
      // The canvas goes back to the pool only once no renderer is still being built on its context.
      if (disposed) { created.dispose(); if (pendingLoads === 0) returnCanvas(el); return; }
      if (current !== generation) { created.dispose(); return; }
      scene = created;
      setUnavailable(false);
      const resize = () => { if (el.clientWidth && el.clientHeight) scene?.resize(el.clientWidth, el.clientHeight); };
      resize();
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(resize);
        observer.observe(el);
      }
      frame = requestAnimationFrame(tick);
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      fail('context-lost');
    };
    const contextRestored = () => {
      if (disposed) return;
      log.add('info', 'glass', 'context-restored');
      void startScene();
    };
    el.addEventListener('webglcontextlost', contextLost);
    el.addEventListener('webglcontextrestored', contextRestored);
    void startScene();
    return () => {
      disposed = true;
      el.removeEventListener('webglcontextlost', contextLost);
      el.removeEventListener('webglcontextrestored', contextRestored);
      stopScene();
      if (pendingLoads === 0) returnCanvas(el);
      else el.remove();
    };
  }, [inst]);

  return <div ref={host} className={`glass-surface${mini ? ' glass-surface-mini' : ''}`}>
    {unavailable && <p className="glass-unavailable" role="status">Glass unavailable</p>}
  </div>;
}
