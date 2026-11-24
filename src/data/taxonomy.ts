import raw from './taxonomy.json';
import type { AromaList, Category, Descriptor, Family, Placement, Taxonomy } from './types';

export const TAXONOMY = raw as Taxonomy;
const byId = new Map(TAXONOMY.descriptors.map((d) => [d.id, d]));
const catById = new Map(TAXONOMY.categories.map((c) => [c.id, c]));

export function descriptor(id: string): Descriptor {
  const d = byId.get(id);
  if (!d) throw new Error(`unknown descriptor: ${id}`);
  return d;
}
export function categoryById(id: string): Category {
  const c = catById.get(id);
  if (!c) throw new Error(`unknown category: ${id}`);
  return c;
}
export function placementOf(id: string, list: AromaList): Placement | undefined {
  return descriptor(id).placements.find((p) => p.list === list);
}
export function descriptorsForList(list: AromaList) {
  return TAXONOMY.families
    .map((family: Family) => ({
      family,
      categories: TAXONOMY.categories
        .filter((c) => c.family === family.id && c.lists.includes(list))
        .map((category) => ({
          category,
          descriptors: TAXONOMY.descriptors.filter((d) => d.placements.some((p) => p.list === list && p.category === category.id)),
        })),
    }))
    .filter((f) => f.categories.length > 0);
}
