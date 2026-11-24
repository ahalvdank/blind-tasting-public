import type { WineInstance } from '../data/types';
import type { RoundAnswers } from '../scoring/types';
import { AromaPicker } from './AromaPicker';
import { LocationPicker } from './LocationPicker';
import { RangeStepper } from './RangeStepper';
import { ScaleInput } from './ScaleInput';
import { WinePicker } from './WinePicker';
import './sheet.css';

function Choices<T extends string | boolean>({ label, choices, value, onChange }: {
  label: string; choices: { name: string; value: T }[]; value?: T; onChange: (v: T) => void;
}) {
  return <div className="sheet-field" role="radiogroup" aria-label={label}>
    <div className="sheet-field-title">{label}</div>
    <div className="sheet-chips">{choices.map((choice) => <button key={String(choice.value)} type="button" role="radio"
      aria-checked={value === choice.value} className={`sheet-chip ${value === choice.value ? 'selected' : ''}`}
      onClick={() => onChange(choice.value)}>{choice.name}</button>)}</div>
  </div>;
}

export function Sheet({ inst, answers, onChange, onSubmit }: {
  inst: WineInstance; answers: RoundAnswers; onChange: (patch: Partial<RoundAnswers>) => void; onSubmit: () => void;
}) {
  const white = inst.color === 'white';
  const year = new Date().getFullYear();
  return <form className="tasting-sheet" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
    <header className="sheet-header">
      <p className="sheet-eyebrow">Deductive tasting sheet</p>
      <h1>Record your call</h1>
      <p>Mark what you observe before revealing the wine.</p>
    </header>
    <div className="sheet-identity">
      <WinePicker value={answers.wine} onChange={(wine) => onChange({ wine })} />
      <LocationPicker country={answers.country} region={answers.region} onChange={onChange} />
      <RangeStepper kind="vintage" value={answers.vintage} defaultCenter={year - 3} onChange={(vintage) => onChange({ vintage })} />
      <RangeStepper kind="abv" value={answers.abv} defaultCenter={130} onChange={(abv) => onChange({ abv })} />
    </div>
    <section className="sheet-section"><h2>Visual <span>(2)</span></h2>
      <ScaleInput scale={white ? 'whiteIntensity' : 'redIntensity'} label="Color intensity" value={answers.intensityPos} onChange={(intensityPos) => onChange({ intensityPos })} />
      <ScaleInput scale={white ? 'whiteHue' : 'redHue'} label="Hue" value={answers.huePos} onChange={(huePos) => onChange({ huePos })} />
    </section>
    <section className="sheet-section"><h2>Aromatic <span>(2)</span></h2>
      <Choices label="Healthy" choices={[{ name: 'Yes', value: true }, { name: 'No', value: false }]} value={answers.healthy} onChange={(healthy) => onChange({ healthy })} />
      <ScaleInput scale="aromaIntensity" label="Aroma intensity" value={answers.aromaIntensityPos} onChange={(aromaIntensityPos) => onChange({ aromaIntensityPos })} />
    </section>
    <section className="sheet-section" aria-label="Aroma components"><h2>Aroma components <span>(6)</span></h2>
      <AromaPicker list={inst.list} selected={answers.aromas} onChange={(aromas) => onChange({ aromas })} />
    </section>
    <section className="sheet-section"><h2>Structure <span>(6)</span></h2>
      <Choices label="Carbonation" choices={(['NA', 'flat', 'spritzy', 'lively'] as const).map((v) => ({ name: v === 'NA' ? 'NA' : v[0]!.toUpperCase() + v.slice(1), value: v }))}
        value={answers.carbonation} onChange={(carbonation) => onChange({ carbonation })} />
      <ScaleInput scale="dryness" label="Dryness" value={answers.drynessPos} onChange={(drynessPos) => onChange({ drynessPos })} />
      <ScaleInput scale="acidity" label="Acidity" value={answers.acidityPos} onChange={(acidityPos) => onChange({ acidityPos })} />
      <ScaleInput scale="tannin" label="Tannin" value={typeof answers.tanninPos === 'number' ? answers.tanninPos : undefined}
        na={white ? { selected: answers.tanninPos === 'NA', onSelect: () => onChange({ tanninPos: 'NA' }) } : undefined}
        onChange={(tanninPos) => onChange({ tanninPos })} />
      <ScaleInput scale="body" label="Body" value={answers.bodyPos} onChange={(bodyPos) => onChange({ bodyPos })} />
      <ScaleInput scale="alcohol" label="Alcohol level" value={answers.alcoholPos} onChange={(alcoholPos) => onChange({ alcoholPos })} />
    </section>
    <section className="sheet-section"><h2>Conclusion <span>(3 + 6)</span></h2>
      <Choices label="Quality" choices={[{ name: 'Poor', value: 'poor' }, { name: 'Good', value: 'good' }, { name: 'Outstanding', value: 'outstanding' }] as const} value={answers.quality} onChange={(quality) => onChange({ quality })} />
      <Choices label="Readiness" choices={[{ name: 'Drink now', value: 'drinkNow' }, { name: 'Could age', value: 'couldAge' }, { name: 'Needs aging', value: 'needsAging' }, { name: 'Tired', value: 'tired' }] as const}
        value={answers.readiness} onChange={(readiness) => onChange({ readiness })} />
      <label className="sheet-field sheet-comments">Comments
        <textarea value={answers.comments} onChange={(e) => onChange({ comments: e.target.value })} placeholder="Your reasoning, in your own words" rows={5} />
      </label>
    </section>
    <button className="sheet-submit" data-submit type="submit">Submit sheet</button>
  </form>;
}
