import { ANSWERS, countriesForWine, region, regionsForCountry, regionsForWineCountry, wineOption, winesByGroup } from './answers';

test('every region points at a real country, and parents share that country', () => {
  const countries = new Set(ANSWERS.countries.map((c) => c.id));
  for (const r of ANSWERS.regions) {
    expect(countries.has(r.country)).toBe(true);
    if (r.parent) expect(region(r.parent).country).toBe(r.country);
  }
});
test('regions are filtered by country', () => {
  const spain = regionsForCountry('spain').map((r) => r.id);
  expect(spain).toContain('rioja-gran-reserva');
  expect(spain).not.toContain('sancerre');
});
test('wines are grouped as on the docx', () => {
  const g = winesByGroup();
  expect(g.sparkling.map((w) => w.id)).toEqual(['moscato-dasti', 'prosecco', 'cava', 'champagne']);
  expect(g.fortified).toHaveLength(10);
});
test('ids are unique across each list', () => {
  for (const list of [ANSWERS.wines, ANSWERS.countries, ANSWERS.regions]) {
    const ids = list.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
});

test('each wine option has valid, distinct country and region choices', () => {
  const countries = new Set(ANSWERS.countries.map((c) => c.id));
  for (const wine of ANSWERS.wines) {
    expect(wine.locations.length, wine.id).toBeGreaterThan(0);
    expect(new Set(wine.locations.map((x) => x.country)).size, wine.id).toBe(wine.locations.length);
    for (const location of wine.locations) {
      expect(countries.has(location.country), wine.id).toBe(true);
      expect(location.regions.length, `${wine.id}/${location.country}`).toBeGreaterThan(0);
      expect(new Set(location.regions).size, `${wine.id}/${location.country}`).toBe(location.regions.length);
      for (const id of location.regions) expect(region(id).country, `${wine.id}/${id}`).toBe(location.country);
    }
  }
});

test('a wine picker offers only its documented countries and regions, plus parent regions', () => {
  expect(countriesForWine('sauvignon-blanc').map((c) => c.id)).toEqual(['france', 'usa', 'chile', 'new-zealand']);
  const france = regionsForWineCountry('sauvignon-blanc', 'france').map((r) => r.id);
  expect(france).toEqual(['loire-valley', 'sancerre', 'pouilly-fume', 'bordeaux', 'graves', 'pessac-leognan']);
  expect(regionsForWineCountry('sauvignon-blanc', 'usa').map((r) => r.id)).toEqual(['california', 'napa-valley', 'sonoma-county']);
  expect(regionsForWineCountry('sauvignon-blanc', 'spain')).toEqual([]);
  expect(regionsForWineCountry('pinot-noir', 'france').map((r) => r.id)).toEqual(['burgundy', 'gevrey-chambertin', 'chambolle-musigny']);
  expect(regionsForWineCountry('malbec', 'argentina').map((r) => r.id)).toEqual(['argentina-unspecified']);
  expect(wineOption('port-ruby').locations).toEqual([{ country: 'portugal', regions: ['douro-valley'] }]);
});
