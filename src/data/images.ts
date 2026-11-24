import raw from './images.json';
import { categoryById, descriptor } from './taxonomy';

export interface ImageRef { src: string | null; hue: number }
type ImageEntry = { src: string; license: string; author: string; sourceUrl: string };
type GenericEntry = { src: null; hue: number };
const images = raw as Record<string, ImageEntry | GenericEntry>;

/** The category's configured generic-cue hue, else a stable hash of its id. */
function categoryHue(id: string): number {
  const configured = images[`category:${id}`];
  if (configured && configured.src === null) return configured.hue;
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 360;
}

export function imageFor(descriptorId: string): ImageRef {
  const category = descriptor(descriptorId).placements[0]?.category;
  if (!category) throw new Error(`descriptor has no placement: ${descriptorId}`);
  return { src: images[descriptorId]?.src ?? null, hue: categoryHue(category) };
}

/**
 * The category's fixed cluster of member photos: the same for every wine, so it hints at the category but never
 * at which member the wine holds.
 */
export function categoryClusterPhotos(categoryId: string): string[] {
  return categoryById(categoryId).cluster.flatMap((id) => {
    const entry = images[id];
    return entry?.src ? [entry.src] : [];
  });
}

export function genericImageFor(categoryId: string): ImageRef {
  const entry = images[`category:${categoryId}`];
  if (!entry || entry.src !== null) throw new Error(`generic category cue missing: ${categoryId}`);
  return { src: null, hue: entry.hue };
}
