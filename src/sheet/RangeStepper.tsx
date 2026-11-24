import { useEffect, useState } from 'react';

type Range = { lo: number; hi: number };
type Props =
  | { kind: 'vintage'; value?: Range | 'NV'; defaultCenter: number; onChange: (v: Range | 'NV') => void }
  | { kind: 'abv'; value?: Range; defaultCenter: number; onChange: (v: Range) => void };

export function RangeStepper(p: Props) {
  const value = p.value && p.value !== 'NV' ? p.value : { lo: p.defaultCenter, hi: p.defaultCenter };
  const maxSpan = p.kind === 'vintage' ? 2 : 5;
  const unit = p.kind === 'vintage' ? ['earlier', 'later'] : ['lower', 'higher'];
  const asText = (n: number) => p.kind === 'vintage' ? String(n) : (n / 10).toFixed(1);
  const [from, setFrom] = useState(asText(value.lo));
  const [to, setTo] = useState(asText(value.hi));
  useEffect(() => { setFrom(asText(value.lo)); setTo(asText(value.hi)); }, [value.lo, value.hi, p.kind]);
  const commitText = (side: 'lo' | 'hi', text: string) => {
    const parsed = Number(text);
    if (!Number.isFinite(parsed) || text.trim() === '') { setFrom(asText(value.lo)); setTo(asText(value.hi)); return; }
    const n = p.kind === 'vintage' ? Math.round(parsed) : Math.round(parsed * 10);
    const next = { ...value, [side]: n };
    if (next.hi - next.lo > maxSpan) {
      if (side === 'lo') next.hi = next.lo + maxSpan;
      else next.lo = next.hi - maxSpan;
    }
    if (next.lo > next.hi) {
      if (side === 'lo') next.hi = next.lo;
      else next.lo = next.hi;
    }
    setFrom(asText(next.lo)); setTo(asText(next.hi)); p.onChange(next);
  };
  const change = (side: 'lo' | 'hi', delta: number) => {
    if (!p.value || p.value === 'NV') {
      p.onChange({ lo: p.defaultCenter, hi: p.defaultCenter });
      return;
    }
    const next = { ...value, [side]: value[side] + delta };
    if (next.hi - next.lo > maxSpan) {
      if (side === 'hi') next.lo = next.hi - maxSpan;
      else next.hi = next.lo + maxSpan;
    }
    if (next.lo > next.hi) {
      if (side === 'lo') next.hi = next.lo;
      else next.lo = next.hi;
    }
    p.onChange(next);
  };
  const display = p.value === 'NV' ? 'NV' : p.kind === 'vintage'
    ? `${value.lo}–${value.hi}` : `${(value.lo / 10).toFixed(1)}–${(value.hi / 10).toFixed(1)}%`;
  return <div className="sheet-field range-stepper">
    <div className="sheet-field-title">{p.kind === 'vintage' ? 'Vintage' : 'Alcohol by volume'}</div>
    <div className="range-display">{display}</div>
    <div className="range-direct">
      <label>{p.kind === 'vintage' ? 'Vintage from' : 'ABV from'}
        <input type="number" inputMode="decimal" value={from} disabled={p.value === 'NV'} onChange={(e) => setFrom(e.target.value)} onBlur={() => commitText('lo', from)} /></label>
      <label>{p.kind === 'vintage' ? 'Vintage to' : 'ABV to'}
        <input type="number" inputMode="decimal" value={to} disabled={p.value === 'NV'} onChange={(e) => setTo(e.target.value)} onBlur={() => commitText('hi', to)} /></label>
    </div>
    <div className="range-controls">
      <span>From</span>
      <button type="button" aria-label={`From: ${unit[0]}`} onClick={() => change('lo', -1)}>−</button>
      <button type="button" aria-label={`From: ${unit[1]}`} onClick={() => change('lo', 1)}>+</button>
      <span>To</span>
      <button type="button" aria-label={`To: ${unit[0]}`} onClick={() => change('hi', -1)}>−</button>
      <button type="button" aria-label={`To: ${unit[1]}`} onClick={() => change('hi', 1)}>+</button>
      {p.kind === 'vintage' && <button type="button" aria-pressed={p.value === 'NV'} onClick={() => p.onChange(p.value === 'NV' ? { lo: p.defaultCenter, hi: p.defaultCenter } : 'NV')}>NV</button>}
    </div>
  </div>;
}
