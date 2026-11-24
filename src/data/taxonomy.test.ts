import source from './taxonomy.source.json';
import committed from './taxonomy.json';
import { buildTaxonomy } from '../../scripts/build-taxonomy.mjs';
import { descriptor, placementOf, descriptorsForList, TAXONOMY } from './taxonomy';

test('committed taxonomy.json matches a fresh build (run npm run build:taxonomy)', () => {
  expect(committed).toEqual(buildTaxonomy(source));
});

test('near-synonym groups are tight; everything else is a singleton', () => {
  expect(descriptor('grapefruit').group).toBe('grapefruit+pomelo');
  expect(descriptor('pomelo').group).toBe('grapefruit+pomelo');
  expect(descriptor('lemon').group).toBe('lemon+lime');
  expect(descriptor('apple').group).toBe('apple');
});

test('a descriptor may sit in different categories on different lists', () => {
  expect(placementOf('chalk', 'white')?.category).toBe('mineral');
  expect(placementOf('chalk', 'red')?.category).toBe('earth');
  expect(placementOf('grapefruit', 'red')).toBeUndefined();
});

test('dried and baked red fruit are separate descriptors in the red baked/dried category', () => {
  expect(descriptor('dried-red-fruit').name).toBe('Dried red fruit');
  expect(descriptor('baked-red-fruit').name).toBe('Baked red fruit');
  expect(placementOf('dried-red-fruit', 'red')?.category).toBe('baked-dried');
  expect(placementOf('baked-red-fruit', 'red')?.category).toBe('baked-dried');
  expect(descriptor('dried-red-fruit').group).not.toBe(descriptor('baked-red-fruit').group);
});

test('stage belongs to a placement, and one descriptor can serve different styles', () => {
  expect(placementOf('apple', 'white')?.stage).toBe('primary');
  expect(placementOf('petrol', 'white')?.stage).toBe('tertiary');
  expect(placementOf('toast', 'white')?.stage).toBe('secondary');
  expect(placementOf('coconut', 'white')?.category).toBe('tropical-fruit');
  expect(placementOf('coconut', 'white')?.stage).toBe('primary');
  expect(placementOf('coconut', 'red')?.category).toBe('oak');
  expect(placementOf('coconut', 'red')?.stage).toBe('secondary');
  expect(placementOf('pine', 'white')?.stage).toBe('primary');
  expect(placementOf('pine', 'red')?.stage).toBe('tertiary');
  expect(descriptor('coconut').placements.filter((p) => p.list === 'white')).toHaveLength(1);
});

test('every category has a 1-3 member cluster drawn from its own descriptors', () => {
  for (const c of TAXONOMY.categories) {
    expect(c.cluster.length).toBeGreaterThanOrEqual(1);
    expect(c.cluster.length).toBeLessThanOrEqual(3);
    for (const id of c.cluster) expect(descriptor(id).placements.some((p) => p.category === c.id)).toBe(true);
  }
});

test('ids are unique and slugs are stable', () => {
  const ids = TAXONOMY.descriptors.map((d) => d.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(descriptor('toasted-hazelnut').name).toBe('Toasted hazelnut');
});

test('sheet grouping for the white list follows source order', () => {
  const white = descriptorsForList('white');
  expect(white.map((f) => f.family.id)).toEqual(['fruit', 'bakeshop', 'mineral', 'garden', 'faults']);
  expect(white[0]!.categories.map((c) => c.category.id)).toEqual(['tree-fruit', 'citrus-fruit', 'tropical-fruit']);
});

test('build rejects a descriptor listed twice on the same list', () => {
  const bad = structuredClone(source) as typeof source;
  (bad.categories[0] as { white: string[] }).white.push('Lemon');
  expect(() => buildTaxonomy(bad)).toThrow(/lemon.*twice.*white/i);
});
