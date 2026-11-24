import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { token, creditAuthor, mergeManifest } from './normalize.mjs';

test('credits use the named Commons creator instead of embedded license boilerplate', () => {
  assert.equal(creditAuthor('File:Almonds 1.jpg', 'Loadmaster (David R. Tribble\nEmail the author'), 'Loadmaster (David R. Tribble)');
  assert.equal(creditAuthor('File:Dirt road, Ondřejovsko (2).jpg', 'I would appreciate being notified'), 'Pavel Ševela');
});

test('photo token is a 256 px circular WebP with transparent corners', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'blind-tasting-token-'));
  try {
    const input = join(dir, 'in.png'), output = join(dir, 'out.webp');
    await sharp({ create: { width: 32, height: 32, channels: 3, background: '#a34a2e' } }).png().toFile(input);
    await token(input, output);
    const image = sharp(output);
    const meta = await image.metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, 256); assert.equal(meta.height, 256);
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(data[3], 0);
    assert.ok(data[(128 * info.width + 128) * info.channels + 3] > 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a foreground mask places the subject on white inside the circle', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'blind-tasting-mask-'));
  try {
    const input = join(dir, 'in.png'), mask = join(dir, 'mask.png'), output = join(dir, 'out.webp');
    await sharp({ create: { width: 32, height: 32, channels: 3, background: '#167b62' } })
      .composite([{ input: { create: { width: 12, height: 12, channels: 3, background: '#c94836' } }, left: 10, top: 10 }])
      .png().toFile(input);
    await sharp({ create: { width: 32, height: 32, channels: 3, background: '#000' } })
      .composite([{ input: { create: { width: 12, height: 12, channels: 3, background: '#fff' } }, left: 10, top: 10 }])
      .png().toFile(mask);
    await token(input, output, mask);
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 4)];
    assert.ok(pixel(128, 128)[0] > pixel(128, 128)[1], 'red subject remains');
    assert.ok(pixel(15, 128).slice(0, 3).every((v) => v > 235), 'background is white');
    assert.equal(pixel(0, 0)[3], 0, 'outer corner stays transparent');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('re-normalizing keeps category cues and project-made tokens instead of restoring a Commons pick', () => {
  const existing = {
    'category:citrus-fruit': { src: null, hue: 56 },
    yeast: { src: '/aromas/yeast-granules-render.webp', license: 'Project-generated' },
    lemon: { src: '/aromas/lemon.webp', license: 'CC BY-SA 4.0', title: 'old' },
  };
  const regenerated = {
    yeast: { src: '/aromas/yeast.webp', license: 'CC BY 4.0', title: 'Instant Yeast package' },
    lemon: { src: '/aromas/lemon.webp', license: 'CC BY-SA 4.0', title: 'new' },
  };
  const merged = mergeManifest(existing, regenerated);
  assert.deepEqual(merged['category:citrus-fruit'], existing['category:citrus-fruit']);
  assert.deepEqual(merged.yeast, existing.yeast);
  assert.equal(merged.lemon.title, 'new');
});

test('an --only run replaces just the named tokens and keeps every other credit', () => {
  const existing = {
    lemon: { src: '/aromas/lemon.webp', license: 'CC BY-SA 4.0', title: 'old lemon' },
    horse: { src: '/aromas/horse.webp', license: 'CC0', title: 'old horse' },
  };
  const merged = mergeManifest(existing, { horse: { src: '/aromas/horse.webp', license: 'CC0', title: 'new horse' } }, new Set(['horse']));
  assert.equal(merged.lemon.title, 'old lemon');
  assert.equal(merged.horse.title, 'new horse');
  assert.equal(mergeManifest(existing, {}, undefined).lemon, undefined, 'a full run drops what it did not regenerate');
});
