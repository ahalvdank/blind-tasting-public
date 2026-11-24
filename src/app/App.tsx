import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { instance } from '../data/instance';
import { faultsFor } from '../data/faults';
import { wineProfile } from '../data/wines';
import { installErrorCapture, log } from '../debug/eventLog';
import { DebugOverlay } from '../debug/DebugOverlay';
import { CueCheck } from '../debug/CueCheckView';
import { createProofInput, type ProofInput, type ProofInputStatus } from '../glass/render/proofInput';
import { GlassCanvas } from '../glass/GlassCanvas';
import { setToneOverride } from '../glass/render/GlassScene';
import { EMPTY_ANSWERS, type RoundAnswers } from '../scoring/types';
import { Sheet } from '../sheet/Sheet';
import type { DeviceWindow } from '../sensors/device';
import { localKV } from '../storage/kv';
import { parseParams, type AppParams } from './params';
import { createAppStore } from './store';
import { Home } from '../screens/Home';
import { Calibrate } from '../screens/Calibrate';
import { Round } from '../screens/Round';
import { Results } from '../screens/Results';
import { RotatePrompt } from '../screens/RotatePrompt';
import { Credits } from '../screens/Credits';
import './app.css';

const M1_PROOFS = [
  { id: 'sancerre', label: 'Sancerre' },
  { id: 'rioja-gran-reserva', label: 'Rioja' },
  { id: 'champagne-nv', label: 'Champagne' },
  { id: 'tawny-10', label: 'Tawny' },
] as const;

/** Previews show a healthy wine unless the link forces a fault (`?fault=oxidized` to review the browner color). */
function GlassPreview({ wineId, seed, fault }: { wineId: string; seed: number; fault: string | null }) {
  const [selectedWine, setSelectedWine] = useState(wineId);
  const inst = useMemo(() => {
    const profile = wineProfile(selectedWine);
    const allowed = fault !== null && faultsFor(profile).some((f) => f.id === fault);
    return instance(profile, { seed, nowYear: 2026, fault: allowed ? fault : null });
  }, [selectedWine, seed, fault]);
  const [tilt, setTilt] = useState(0);
  const [fps, setFps] = useState<number | null>(null);
  const [motionStatus, setMotionStatus] = useState<ProofInputStatus>({ mode: 'manual', message: 'Use the slider or enable iPhone motion.' });
  const inputRef = useRef<ProofInput | null>(null);
  useEffect(() => {
    const input = createProofInput({
      win: window as unknown as DeviceWindow & Window,
      clock: { now: () => Date.now(), setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (id) => window.clearTimeout(id) },
      log, onStatus: setMotionStatus,
    });
    inputRef.current = input;
    return () => { inputRef.current = null; input.dispose(); };
  }, []);
  return <main className="glass-proof-screen">
    <header className="glass-proof-header">
      <div><p className="eyebrow">M1 · GLASS STUDY</p><h1>Color &amp; clarity</h1></div>
      <span>{inst.profileId.replaceAll('-', ' ')} / {seed}</span>
    </header>
    <nav className="glass-proof-wines" aria-label="M1 wine proofs">
      {M1_PROOFS.map(({ id, label }) => <button key={id} type="button" aria-label={`Preview ${label}`} aria-pressed={selectedWine === id} onClick={() => {
        const next = new URL(window.location.href);
        next.searchParams.set('wine', id);
        window.history.replaceState({}, '', next);
        setSelectedWine(id);
      }}>{label}</button>)}
    </nav>
    <div data-testid="glass-proof" data-wine={inst.profileId} className="glass-proof-stage">
      <GlassCanvas key={inst.profileId} inst={inst} getLive={() => inputRef.current!.getLive()} swirlCount={0} onFps={setFps} />
    </div>
    <div className="glass-proof-control">
      <label htmlFor="proof-tilt">Tilt the glass <output>{tilt}°</output></label>
      <input id="proof-tilt" type="range" aria-label="Tilt" min={-45} max={45} value={tilt} onChange={(e) => {
        const degrees = Number(e.target.value); inputRef.current?.setManualTilt(degrees); setTilt(degrees);
      }} onPointerUp={() => inputRef.current?.releaseManualTilt()} onKeyUp={() => inputRef.current?.releaseManualTilt()} onBlur={() => inputRef.current?.releaseManualTilt()} />
      <div className="glass-proof-motion">
        <button type="button" disabled={motionStatus.mode === 'sensor' || motionStatus.mode === 'requesting' || motionStatus.mode === 'calibrating'} onClick={() => {
          void inputRef.current?.enableMotion().catch((error) => log.add('error', 'proof motion', String(error)));
        }}>Enable motion</button>
        <p data-testid="proof-motion-status" aria-live="polite">{motionStatus.message}</p>
      </div>
      <p className="glass-proof-fps" data-testid="glass-fps" aria-live="polite">Frame rate · {fps === null ? 'measuring…' : `${fps} fps`}</p>
    </div>
  </main>;
}

function SheetPreview({ wineId }: { wineId: string }) {
  const inst = useMemo(() => instance(wineProfile(wineId), { seed: 1, nowYear: 2026, fault: null }), [wineId]);
  const [answers, setAnswers] = useState<RoundAnswers>(() => ({ ...EMPTY_ANSWERS, aromas: [] }));
  return <main style={{ minHeight: '100vh', background: '#eee5d7' }}>
    <Sheet inst={inst} answers={answers} onChange={(patch) => setAnswers((a) => ({ ...a, ...patch }))} onSubmit={() => {}} />
  </main>;
}

function AppMain({ params }: { params: AppParams }) {
  const [showDebug, setShowDebug] = useState(params.debug);
  const [storageFailed, setStorageFailed] = useState(false);
  const [{ store, storageUnavailable }] = useState(() => {
    let storage: Storage | undefined;
    let storageUnavailable = false;
    try { storage = window.localStorage; } catch (err) {
      storageUnavailable = true;
      log.add('warn', 'localStorage unavailable', String(err));
    }
    return { storageUnavailable, store: createAppStore({ kv: localKV(storage, log, () => queueMicrotask(() => setStorageFailed(true))), log,
      win: window as unknown as DeviceWindow & Window, params,
      clock: { now: () => Date.now(), setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (id) => window.clearTimeout(id) } }) };
  });
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    const off = installErrorCapture(window, log);
    return () => { off(); store.dispose(); };
  }, [store]);
  return <>
    {(storageUnavailable || storageFailed) && <p className="storage-warning" role="status">Storage is unavailable. Your progress and results will not be saved on this device.</p>}
    {snapshot.screen === 'home' && <Home store={store} initialMode={params.mode} onDebug={() => setShowDebug(true)}
      resumable={snapshot.round?.phase === 'tasting' ? snapshot.round : null} />}
    {snapshot.screen === 'calibrate' && <Calibrate store={store} />}
    {snapshot.screen === 'round' && <Round store={store} snapshot={snapshot} />}
    {snapshot.screen === 'results' && <Results store={store} snapshot={snapshot} />}
    {snapshot.screen === 'credits' && <Credits onBack={store.goHome} />}
    {snapshot.screen === 'cue' && <CueCheck log={store.log} onClose={store.closeCue} />}
    {showDebug && snapshot.screen !== 'cue' && <DebugOverlay store={store} snapshot={snapshot} onCue={store.openCue} />}
    <RotatePrompt />
  </>;
}

export function App() {
  const params = parseParams(window.location.search);
  setToneOverride(params.tone);
  if (params.preview === 'glass') return <GlassPreview wineId={params.wine || 'sancerre'} seed={params.seed ?? 1} fault={params.fault ?? null} />;
  if (params.preview === 'sheet') return <SheetPreview wineId={params.wine || 'sancerre'} />;
  return <AppMain params={params} />;
}
