import { ANSWERS, regionsForCountry } from '../data/answers';
import type { Region } from '../data/types';

function orderedRegions(country: string): Region[] {
  const all = regionsForCountry(country);
  const out: Region[] = [];
  const visit = (parent?: string) => {
    for (const region of all.filter((r) => r.parent === parent)) {
      out.push(region);
      visit(region.id);
    }
  };
  visit();
  return out;
}

export function LocationPicker({ country, region, onChange }: {
  country?: string; region?: string; onChange: (patch: { country?: string; region?: string }) => void;
}) {
  return <div className="location-fields">
    <label className="sheet-field">Country
      <select aria-label="Country" value={country ?? ''} onChange={(e) => onChange({ country: e.target.value || undefined, region: undefined })}>
        <option value="">Choose country</option>
        {ANSWERS.countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
    <label className="sheet-field">Region
      <select aria-label="Region" value={region ?? ''} disabled={!country} onChange={(e) => onChange({ region: e.target.value || undefined })}>
        <option value="">Choose region</option>
        {country && orderedRegions(country).map((r) => <option key={r.id} value={r.id}>{r.parent ? '  ' : ''}{r.name}</option>)}
      </select>
    </label>
  </div>;
}
