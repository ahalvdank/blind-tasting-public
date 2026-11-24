import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { m1Descriptors, onlyArg, selectRows } from './m1-descriptors.mjs';

const mask = Buffer.from('<svg width="256" height="256"><circle cx="128" cy="128" r="126" fill="#fff"/></svg>');

export async function token(input, out, foregroundMask) {
  let photo;
  if (foregroundMask) {
    const { data: alpha, info } = await sharp(foregroundMask).greyscale().raw().toBuffer({ resolveWithObject: true });
    const isolated = await sharp(input).flatten({ background: '#fff' })
      .joinChannel(alpha, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
    const subject = await sharp(isolated).trim({ background: '#00000000', threshold: 8 })
      .resize(210, 210, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .modulate({ saturation: 1.05 }).linear(1.03, -3).png().toBuffer();
    photo = await sharp({ create: { width: 256, height: 256, channels: 4, background: '#fff' } })
      .composite([{ input: subject, left: 23, top: 23 }]).png().toBuffer();
  } else {
    photo = await sharp(input).resize(256, 256, { fit: 'cover', position: sharp.strategy.attention })
      .modulate({ saturation: 1.05 }).linear(1.03, -3).png().toBuffer();
  }
  await sharp(photo).composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 80 }).toFile(out);
}

function licenseLink(candidate) {
  if (candidate.licenseUrl) return candidate.licenseUrl.replace(/^http:/, 'https:');
  if (candidate.license === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if (candidate.license.toLowerCase() === 'public domain') return 'https://commons.wikimedia.org/wiki/Commons:Licensing#Public_domain';
  throw new Error(`Missing license URL: ${candidate.title}`);
}

export function creditAuthor(title, author) {
  if (title === 'File:Almonds 1.jpg') return 'Loadmaster (David R. Tribble)';
  if (title === 'File:Dirt road, Ondřejovsko (2).jpg') return 'Pavel Ševela';
  return author;
}

/**
 * The manifest also holds entries this pipeline does not produce: the generic `category:*` cues the round
 * renders (dropping one crashes the glass) and project-made tokens that replaced a Commons pick (the yeast
 * package photo printed its own answer). Those survive a re-run; Commons entries are refreshed. An `only` run
 * regenerates just those tokens and keeps every other entry as it was.
 */
export function mergeManifest(existing, regenerated, only) {
  const merged = { ...regenerated };
  for (const [key, entry] of Object.entries(existing)) {
    if (key.startsWith('category:') || entry.license === 'Project-generated' || (only && !only.has(key))) merged[key] = entry;
  }
  return merged;
}

export async function normalizeAll(only) {
  const candidates = JSON.parse(readFileSync('.cache/images/candidates.json', 'utf8'));
  const picks = JSON.parse(readFileSync('scripts/images/picks.json', 'utf8'));
  const all = m1Descriptors();
  if (Object.keys(picks).length !== all.length) throw new Error(`Expected ${all.length} picks, found ${Object.keys(picks).length}`);
  const rows = selectRows(all, only);
  mkdirSync('public/aromas', { recursive: true });
  const existing = existsSync('src/data/images.json') ? JSON.parse(readFileSync('src/data/images.json', 'utf8')) : {};
  const manifest = {};
  for (const { id } of rows) {
    if (existing[id]?.license === 'Project-generated') continue;
    const title = picks[id];
    const choice = candidates[id]?.find((item) => item.title === title);
    if (!title || !choice || !existsSync(choice.file)) throw new Error(`No candidate for ${id} pick ${title}`);
    if (!choice.author || choice.author === 'Unknown') throw new Error(`No author for ${id} pick ${title}`);
    const src = `/aromas/${id}.webp`;
    const foregroundMask = `scripts/images/masks/${id}.png`;
    await token(choice.file, `public${src}`, existsSync(foregroundMask) ? foregroundMask : undefined);
    manifest[id] = { src, title: choice.title.replace(/^File:/, ''), author: creditAuthor(choice.title, choice.author),
      license: choice.license, licenseUrl: licenseLink(choice), sourceUrl: choice.sourceUrl };
    process.stdout.write(`${id}: ${choice.title}\n`);
  }
  writeFileSync('src/data/images.json', `${JSON.stringify(mergeManifest(existing, manifest, only), null, 2)}\n`);
  const { tokensSheet } = await import('./contact-sheet.mjs');
  await tokensSheet();
  return manifest;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  normalizeAll(onlyArg(process.argv)).catch((error) => { console.error(error); process.exitCode = 1; });
}
