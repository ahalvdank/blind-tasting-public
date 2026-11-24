import { useEffect, useRef, useState } from 'react';
import type { AppSnapshot, AppStore } from '../app/store';
import { currentRuntimeEnv, detectRuntime, SIGN_TABLE } from '../sensors/runtime';
import { createRecorder, exportFile, type Trace, type TraceLabel } from './recorder';

const LABELS: TraceLabel[] = ['swirl', 'nose', 'sip', 'walking', 'handling-sheet', 'other'];

function Sparkline({ store }: { store: AppStore }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const values: { t: number; a: number; g: number; r: number }[] = [];
    const off = store.bus.subscribe((f) => {
      const a = Math.hypot(f.accel.x, f.accel.y, f.accel.z);
      values.push({ t: performance.now(), a, g: Math.hypot(f.up.x, f.up.y, f.up.z), r: Math.abs(store.live().rollRad) });
      while (values.length && values[0]!.t < performance.now() - 5000) values.shift();
    });
    const timer = window.setInterval(() => {
      const ctx = canvas.current?.getContext('2d');
      if (!ctx) return;
      const w = ctx.canvas.width, h = ctx.canvas.height, now = performance.now();
      while (values.length && values[0]!.t < now - 5000) values.shift();
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#b8a49e'; ctx.beginPath(); ctx.moveTo(0, h - 1); ctx.lineTo(w, h - 1); ctx.stroke();
      for (const [key, max, color] of [['a', 12, '#ebac77'], ['g', 12, '#a9c7a6'], ['r', 1.2, '#b3b9e7']] as const) {
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
        values.forEach((v, i) => {
          const x = w - (now - v.t) * w / 5000;
          const y = h - Math.min(v[key] / max, 1) * h;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    }, 100);
    return () => { off(); window.clearInterval(timer); };
  }, [store]);
  return <div><canvas className="debug-sparkline" ref={canvas} width={320} height={64} role="img" aria-label="Five second acceleration, gravity and rotation graph" />
    <div className="debug-legend"><span>Acceleration</span><span>Gravity</span><span>Rotation</span></div></div>;
}

export function DebugOverlay({ store, snapshot, onCue }: { store: AppStore; snapshot: AppSnapshot; onCue: () => void }) {
  const runtime = detectRuntime(currentRuntimeEnv(window));
  const recorder = useRef(createRecorder(store.bus, { runtime, userAgent: navigator.userAgent }, store.now));
  const [hidden, setHidden] = useState(snapshot.screen === 'home');
  const [recording, setRecording] = useState(false);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => refresh((n) => n + 1), 250);
    return () => { window.clearInterval(timer); recorder.current.stop(); };
  }, []);
  useEffect(() => { if (snapshot.screen !== 'home') setHidden(false); }, [snapshot.screen]);
  const exportJSON = (name: string, json: string) => {
    void exportFile(name, json, { nav: navigator, doc: document, url: URL });
  };
  const sensor = snapshot.sensor;
  const live = store.live();
  const round = snapshot.round;
  const entries = store.log.entries().slice(-10).reverse();
  return <aside className={`debug-overlay${hidden ? ' debug-overlay-hidden' : ''}`} aria-label="Diagnostics">
    <div className="debug-top"><h2>Diagnostics</h2><button type="button" onClick={() => setHidden((v) => !v)}>{hidden ? 'Show' : 'Hide'}</button></div>
    {!hidden && <div className="debug-body">
      <p>Sensor: {sensor?.mode ?? 'idle'}{sensor?.mode === 'manual' ? ` (${sensor.reason})` : ''} · Runtime: {runtime} · Sign verified: {String(SIGN_TABLE[runtime].verified)}</p>
      <p>swirls: {round?.swirls ?? 0} · sniffs: {round?.sniffs ?? 0} · sips: {round?.sips ?? 0}</p>
      <dl className="debug-values">{Object.entries(live.debug).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl>
      <Sparkline store={store} />
      <div className="debug-actions">
        <button type="button" onClick={() => {
          if (recording) { setTrace(recorder.current.stop()); setRecording(false); }
          else { recorder.current.start(); setTrace(null); setRecording(true); }
        }}>{recording ? 'Stop' : 'Record'}</button>
        <button type="button" disabled={!trace} onClick={() => trace && exportJSON('blind-tasting-trace.json', JSON.stringify(trace))}>Export trace</button>
        <button type="button" onClick={() => exportJSON('blind-tasting-log.json', store.log.toJSON())}>Export log</button>
        <button type="button" onClick={onCue}>Cue check</button>
      </div>
      <div className="debug-labels">{LABELS.map((label) => <button key={label} type="button" disabled={!recording} onClick={() => recorder.current.mark(label)}>{label}</button>)}</div>
      <ol className="debug-log">{entries.map((entry, i) => <li key={`${entry.t}-${i}`}><time>{new Date(entry.t).toLocaleTimeString()}</time> [{entry.kind}] {entry.msg}</li>)}</ol>
    </div>}
  </aside>;
}
