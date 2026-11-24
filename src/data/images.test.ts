import { genericImageFor, imageFor } from './images';
import { existsSync, readdirSync } from 'node:fs';
import images from './images.json';
import { WINES } from './wines';
import { placementOf, categoryById } from './taxonomy';
import { FAULTS, faultAromas } from './faults';
test('placeholder tokens share a hue within a category and differ across categories', () => {
  expect(imageFor('lemon').hue).toBe(imageFor('lime').hue);
  expect(imageFor('lemon').hue).not.toBe(imageFor('apple').hue);
  expect(imageFor('lemon').src).toBe('/aromas/lemon.webp');
  expect(imageFor('rose').src).toBeNull();
  expect(imageFor('yeast').src).toBe('/aromas/yeast-granules-render.webp');
});
test('a token without a photo takes its category\'s configured hue, not a hashed one', () => {
  expect(imageFor('rose')).toEqual({ src: null, hue: genericImageFor('floral').hue });
  expect(imageFor('wet-cardboard').hue).toBe(genericImageFor('cork-taint').hue);
});
test('every fault category has a generic cue', () => {
  for (const f of FAULTS) expect(genericImageFor(f.id).src, f.id).toBeNull();
});
test('every category an M1 wine can reveal has a generic cue with no descriptor photograph', () => {
  const categories = new Set<string>();
  for (const w of WINES) {
    const list = w.color === 'white' ? 'white' : 'red';
    for (const a of w.aromas) for (const id of [a.descriptor, a.driedForm].filter(Boolean) as string[])
      categories.add(placementOf(id, list)!.category);
  }
  expect(categories.size).toBeGreaterThan(4);
  for (const category of categories) {
    const cue = genericImageFor(category); // throws, and would blank the round, if the cue is missing
    expect(cue.src, category).toBeNull();
    expect(cue.hue).toBeGreaterThanOrEqual(0);
    expect(cue.hue).toBeLessThan(360);
  }
});
const LICENSES = /^(CC0|Public domain|CC BY(-SA)? ?\d(\.\d)?)/i;
test('every M1 aroma, dried form, cluster member and fault aroma has a licensed, existing token', () => {
  const need = new Set<string>();
  for (const w of WINES) {
    const list = w.color === 'white' ? 'white' : 'red';
    for (const a of w.aromas) for (const id of [a.descriptor, a.driedForm].filter(Boolean) as string[]) {
      need.add(id);
      for (const m of categoryById(placementOf(id, list)!.category).cluster) need.add(m);
    }
  }
  for (const f of FAULTS) for (const id of [...faultAromas(f.id, 'white'), ...faultAromas(f.id, 'red')]) need.add(id);
  expect(need.has('sweaty-saddle')).toBe(true);
  for (const id of need) {
    const e = (images as unknown as Record<string, { src: string; license: string; author: string; sourceUrl: string; licenseUrl: string }>)[id];
    expect(e, id).toBeDefined();
    if (e!.license === 'Project-generated') {
      expect(e!.sourceUrl).toContain('/scripts/render-yeast-token.py');
      expect(e!.licenseUrl).toBe('');
    } else {
      expect(e!.license).toMatch(LICENSES);
      expect(e!.licenseUrl).toMatch(/^https:\/\//);
    }
    expect(e!.author).not.toBe('Unknown');
    expect(existsSync(`public${e!.src}`), e!.src).toBe(true);
  }
});

test('the published aroma directory contains exactly the credited tokens', () => {
  const expected = Object.values(images).flatMap(({ src }) => src ? [src.replace('/aromas/', '')] : []).sort();
  expect(readdirSync('public/aromas').sort()).toEqual(expected);
});
