import { labelOf, positionCount, positionOf, SCALES, type ScaleId } from '../scoring/scales';

export function ScaleInput({ scale, label, value, onChange, na }: {
  scale: ScaleId; label: string; value?: number; onChange: (pos: number) => void;
  na?: { selected: boolean; onSelect: () => void };
}) {
  const def = SCALES[scale];
  const choices = def.kind === 'midpoint'
    ? Array.from({ length: positionCount(scale) }, (_, pos) => ({ pos, name: labelOf(scale, pos) }))
    : def.levels.map((name, i) => ({ pos: positionOf(scale, i), name }));
  return <div className="sheet-field" role="radiogroup" aria-label={label}>
    <div className="sheet-field-title">{label}</div>
    <div className="sheet-chips">
      {na && <button type="button" role="radio" aria-checked={na.selected} className={`sheet-chip ${na.selected ? 'selected' : ''}`} onClick={na.onSelect}>NA</button>}
      {choices.map(({ pos, name }) => <button key={pos} type="button" role="radio" aria-checked={!na?.selected && value === pos}
        className={`sheet-chip ${!na?.selected && value === pos ? 'selected' : ''}`} onClick={() => onChange(pos)}>{name}</button>)}
    </div>
    {def.kind === 'plusminus' && <div className="sheet-nudges">
      <button type="button" aria-label="Nudge down" disabled={value === undefined || value <= 0 || na?.selected} onClick={() => onChange(value! - 1)}>−</button>
      <output>{value === undefined || na?.selected ? 'Choose a level' : labelOf(scale, value)}</output>
      <button type="button" aria-label="Nudge up" disabled={value === undefined || value >= positionCount(scale) - 1 || na?.selected} onClick={() => onChange(value! + 1)}>+</button>
    </div>}
  </div>;
}
