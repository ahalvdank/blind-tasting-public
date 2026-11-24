import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { instance } from '../data/instance';
import type { WineInstance } from '../data/types';
import { wineProfile } from '../data/wines';
import { palateParams } from '../glass/cues';
import { drawPalateFrame } from '../glass/draw/palate';
import { GlassCanvas } from '../glass/GlassCanvas';
import type { EngineLive } from '../gestures/engine';
import type { EventLog } from './eventLog';
import { cueSummary, cueTrials, type CueLine, type CueTrial } from './cueCheck';
import { exportFile } from './recorder';

const LINES: CueLine[] = ['whiteIntensity', 'redIntensity', 'whiteHue', 'redHue', 'acidity', 'tannin', 'alcohol', 'dryness'];
const LABELS: Record<CueLine, string> = {
  whiteIntensity: 'White intensity', redIntensity: 'Red intensity', whiteHue: 'White hue', redHue: 'Red hue',
  acidity: 'Acidity', tannin: 'Tannin', alcohol: 'Alcohol', dryness: 'Sweetness',
};
const BASE = instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026, fault: null });
const RED_BASE = instance(wineProfile('rioja-gran-reserva'), { seed: 1, nowYear: 2026, fault: null });
const STILL: EngineLive = { rollRad: 0, pitchRad: 0, swirlActive: false, swirlVector: { x: 0, y: 0 }, nosePhase: 'idle', sipHeldMs: 0, debug: {} };
const stillLive = () => STILL;

export function colorTrialInstance(line: CueLine, pos: number): WineInstance {
  const base = line.startsWith('red') ? RED_BASE : BASE;
  const hue = line.endsWith('Hue') ? pos / 2 : 2;
  const intensity = line.endsWith('Intensity') ? pos / 3 : 1;
  return { ...base, appearance: { ...base.appearance, hueValue: hue, rimHueValue: Math.min(4, hue + 0.5),
    intensityValue: intensity, huePos: line.endsWith('Hue') ? pos : 4, intensityPos: line.endsWith('Intensity') ? pos : 3 } };
}

function CueCard({ line, pos, side, onReady }: { line: CueLine; pos: number; side: 'A' | 'B'; onReady: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const color = line.startsWith('white') || line.startsWith('red');
  const wine = useMemo(() => color ? colorTrialInstance(line, pos) : null, [color, line, pos]);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const width = canvas.width, height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    const field = { acidity: 'acidityPos', tannin: 'tanninPos', alcohol: 'alcoholPos', dryness: 'drynessPos' }[line as 'acidity' | 'tannin' | 'alcohol' | 'dryness'];
    const cue = palateParams({ ...BASE.structure, [field]: pos });
    drawPalateFrame(ctx, cue, width, height, 1, { x: 0.5, y: 0.55 });
  }, [line, pos]);
  return <div className="cue-card"><strong>{side}</strong>{wine
    ? <div className="cue-card-glass" data-cue-renderer="webgl"><GlassCanvas mini inst={wine} getLive={stillLive} swirlCount={0} onReady={onReady} /></div>
    : <canvas ref={ref} width={150} height={180} role="img" aria-label={`Cue ${side}`} />}</div>;
}

export function CueCheck({ log, onClose, seed = 1 }: { log: EventLog; onClose: () => void; seed?: number }) {
  const trials = useMemo(() => LINES.flatMap((line, i) => cueTrials(line, 12, seed + i)), [seed]);
  const [results, setResults] = useState<{ trial: CueTrial; picked: 'A' | 'B' }[]>([]);
  const [trueTone, setTrueTone] = useState(false);
  const [nightShift, setNightShift] = useState(false);
  const index = results.length;
  const trial = trials[index];
  // A color pair is judged only once both glasses show this trial's wine, never a previous frame or a blank.
  const [drawn, setDrawn] = useState({ index: -1, count: 0 });
  const markDrawn = useCallback(() => setDrawn((d) => ({ index, count: d.index === index ? d.count + 1 : 1 })), [index]);
  const colorTrial = !!trial && (trial.line.startsWith('white') || trial.line.startsWith('red'));
  const canPick = !colorTrial || (drawn.index === index && drawn.count >= 2);
  const pick = (side: 'A' | 'B') => {
    if (!trial) return;
    const next = [...results, { trial, picked: side }];
    setResults(next);
    if (next.length === trials.length) log.add('cue', 'cue check complete', { trueTone, nightShift, summary: cueSummary(next) });
  };
  const exportResults = () => {
    const json = JSON.stringify({ v: 1, trueTone, nightShift, results, summary: cueSummary(results) }, null, 2);
    void exportFile('blind-tasting-cue-check.json', json, { nav: navigator, doc: document, url: URL });
  };
  return <main className="cue-screen">
    <header><p className="eyebrow">Visual calibration</p><h1>Cue check</h1>
      <button type="button" onClick={onClose}>Close cue check</button></header>
    <div className="cue-settings">
      <label><input type="checkbox" checked={trueTone} onChange={(e) => setTrueTone(e.target.checked)} /> True Tone on</label>
      <label><input type="checkbox" checked={nightShift} onChange={(e) => setNightShift(e.target.checked)} /> Night Shift on</label>
    </div>
    {trial ? <>
      <p className="cue-progress">{index + 1} / {trials.length}</p>
      <h2>{LABELS[trial.line]}</h2><p>Which is higher?</p>
      <div className="cue-pair"><CueCard key={`${index}-A`} line={trial.line} pos={trial.higherSide === 'A' ? trial.higherPos : trial.lowerPos} side="A" onReady={markDrawn} />
        <CueCard key={`${index}-B`} line={trial.line} pos={trial.higherSide === 'B' ? trial.higherPos : trial.lowerPos} side="B" onReady={markDrawn} /></div>
      <div className="cue-choices"><button type="button" disabled={!canPick} onClick={() => pick('A')}>A</button><button type="button" disabled={!canPick} onClick={() => pick('B')}>B</button></div>
    </> : <>
      <h2>What you could distinguish</h2>
      <dl className="cue-summary">{LINES.map((line) => {
        const result = cueSummary(results)[line]!;
        return <div key={line}><dt>{LABELS[line]}</dt><dd>{result.correct} / {result.n} · {result.verdict}</dd></div>;
      })}</dl>
      <button type="button" className="primary-action" onClick={exportResults}>Export cue check</button>
    </>}
  </main>;
}
