import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const data = (path) => JSON.parse(readFileSync(new URL(`../../src/data/${path}`, import.meta.url), 'utf8'));
const wines = ['sancerre', 'rioja-gran-reserva', 'champagne-nv', 'tawny-10'].map((id) => data(`wines/${id}.json`));
const taxonomy = data('taxonomy.json');
const faults = data('faults.json').faults;

export const TERMS = {
  flint: 'flint stone', chalk: 'chalk rock', 'wet-stone': 'wet river stones', grass: 'freshly cut grass',
  gooseberry: 'gooseberries', 'baked-red-fruit': 'baked strawberries', 'dried-red-fruit': 'dried cherries', prune: 'prunes', forest: 'forest floor leaves',
  yeast: "baker's yeast", toast: 'toasted bread slice', biscuit: 'buttermilk biscuits', 'orange-peel': 'orange peel',
  'toasted-hazelnut': 'hazelnuts kernels', coconut: 'coconut halves', smoke: 'smoke from campfire', cigar: 'cigar on white background',
  'red-cherry': 'cherry fruit on white background', dill: 'fresh dill leaves', chives: 'chopped chives',
  vanilla: 'vanilla pods spice', walnut: 'walnut kernels halves',
  'wet-cardboard': 'corrugated cardboard', 'wet-dog': 'wet dog', 'band-aid': 'adhesive bandage', horse: 'horse head',
  'sweaty-saddle': 'western saddle', vinegar: 'vinegar cruet', 'bruised-apple': 'rotten apple', 'stewed-fruit': 'stewed prunes',
};

export function m1Descriptors() {
  const ids = new Set();
  for (const wine of wines) {
    const list = wine.color === 'white' ? 'white' : 'red';
    for (const aroma of wine.aromas) {
      for (const id of [aroma.descriptor, aroma.driedForm].filter(Boolean)) {
        ids.add(id);
        const descriptor = taxonomy.descriptors.find((d) => d.id === id);
        if (!descriptor) throw new Error(`Missing descriptor: ${id}`);
        const placement = descriptor.placements.find((p) => p.list === list);
        if (!placement) throw new Error(`Missing ${list} placement: ${id}`);
        const category = taxonomy.categories.find((c) => c.id === placement.category);
        if (!category) throw new Error(`Missing category: ${placement.category}`);
        for (const member of category.cluster) ids.add(member);
      }
    }
  }
  // Any round can draw a fault, so every fault aroma needs a photo too.
  for (const { id: category } of faults)
    for (const d of taxonomy.descriptors) if (d.placements.some((p) => p.category === category)) ids.add(d.id);
  return [...ids].sort().map((id) => {
    const descriptor = taxonomy.descriptors.find((d) => d.id === id);
    if (!descriptor) throw new Error(`Missing cluster descriptor: ${id}`);
    return { id, term: TERMS[id] ?? descriptor.name };
  });
}

/** `--only=a,b` limits a fetch, contact sheet or normalize run to those descriptors. */
export function onlyArg(argv) {
  const arg = argv.find((a) => a.startsWith('--only='));
  return arg ? new Set(arg.slice('--only='.length).split(',').filter(Boolean)) : undefined;
}

export function selectRows(rows, only) {
  if (!only) return rows;
  for (const id of only) if (!rows.some((row) => row.id === id)) throw new Error(`Not an M1 photo descriptor: ${id}`);
  return rows.filter((row) => only.has(row.id));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const rows = m1Descriptors();
  for (const { id, term } of rows) process.stdout.write(`${id}\t${term}\n`);
  process.stdout.write(`Total: ${rows.length} descriptors\n`);
}
