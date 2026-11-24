import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const slug = (name) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export function buildTaxonomy(source) {
  const groupOf = new Map();
  for (const members of source.synonyms) {
    const g = [...members].sort().join('+');
    for (const id of members) groupOf.set(id, g);
  }
  const descriptors = new Map();
  const categories = [];
  for (const c of source.categories) {
    const lists = ['white', 'red'].filter((l) => Array.isArray(c[l]));
    const memberIds = [];
    for (const list of lists) {
      for (const name of c[list]) {
        const id = slug(name);
        let d = descriptors.get(id);
        if (!d) {
          d = { id, name, group: groupOf.get(id) ?? id, placements: [] };
          descriptors.set(id, d);
        }
        if (d.placements.some((p) => p.list === list)) throw new Error(`${id} is listed twice on the ${list} list`);
        d.placements.push({ list, family: c.family, category: c.id, stage: source.stageOverrides[id] ?? c.stage });
        if (!memberIds.includes(id)) memberIds.push(id);
      }
    }
    categories.push({ id: c.id, name: c.name, family: c.family, lists, cluster: memberIds.slice(0, 3) });
  }
  for (const id of groupOf.keys()) if (!descriptors.has(id)) throw new Error(`synonym ${id} is not a descriptor`);
  return { families: source.families, categories, descriptors: [...descriptors.values()] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = JSON.parse(readFileSync('src/data/taxonomy.source.json', 'utf8'));
  writeFileSync('src/data/taxonomy.json', JSON.stringify(buildTaxonomy(src), null, 2) + '\n');
  console.log('wrote src/data/taxonomy.json');
}
