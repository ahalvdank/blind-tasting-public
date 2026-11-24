import { useState } from 'react';
import { winesByGroup } from '../data/answers';

const GROUPS = [['sparkling', 'Sparkling'], ['white', 'White'], ['red', 'Red'], ['fortified', 'Dessert-Fortified']] as const;
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function WinePicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const wines = winesByGroup();
  return <div className="sheet-field">
    <label className="sheet-field-title" htmlFor="search-wines">Grape / Wine</label>
    <input id="search-wines" type="search" aria-label="Search wines" placeholder="Search grape or wine" value={search} onChange={(e) => setSearch(e.target.value)} />
    <select aria-label="Grape / Wine" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose wine</option>
      {GROUPS.map(([id, name]) => {
        const matching = wines[id].filter((w) => w.id === value || fold(w.name).includes(fold(search)));
        return matching.length > 0 && <optgroup key={id} label={name}>{matching.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</optgroup>;
      })}
    </select>
  </div>;
}
