import { descriptorsForList } from '../data/taxonomy';
import { SCORING } from '../scoring/config';

export function AromaPicker({ list, selected, onChange }: { list: 'white' | 'red'; selected: string[]; onChange: (ids: string[]) => void }) {
  const max = SCORING.maxAromaMarks;
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (selected.length < max) onChange([...selected, id]);
  };
  return <div className="aroma-picker">
    <div className="aroma-count">Aroma marks <strong>{selected.length} / {max}</strong></div>
    <div role="status" aria-live="polite">{selected.length >= max ? `${max} marks max. Remove one to add another.` : ''}</div>
    {descriptorsForList(list).map(({ family, categories }) => <section key={family.id} className="aroma-family">
      <h3>{family.name}</h3>
      {categories.map(({ category, descriptors }) => <div key={category.id} className="aroma-category">
        <h4>{category.name}</h4>
        <div className="sheet-chips">{descriptors.map((d) => <button key={d.id} type="button" aria-pressed={selected.includes(d.id)}
          className={`sheet-chip ${selected.includes(d.id) ? 'selected' : ''}`} onClick={() => toggle(d.id)}>{d.name}</button>)}</div>
      </div>)}
    </section>)}
  </div>;
}
