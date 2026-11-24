import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { m1Descriptors, onlyArg, selectRows } from './m1-descriptors.mjs';

const xml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const label = (text, width, height, size = 13) => Buffer.from(`<svg width="${width}" height="${height}">
  <text x="3" y="${size + 3}" fill="#302b2a" font-family="Arial, sans-serif" font-size="${size}">${xml(text)}</text></svg>`);

async function composeCandidateRows(rows, out) {
  const width = 850, rowHeight = 116, left = 146, cellWidth = 116;
  const layers = [];
  for (const [rowIndex, { id, term }] of rows.entries()) {
    const y = rowIndex * rowHeight;
    layers.push({ input: label(id, 140, 22, 16), left: 10, top: y + 12 });
    layers.push({ input: label(term.slice(0, 20), 140, 18, 10), left: 10, top: y + 35 });
    const candidates = JSON.parse(readFileSync('.cache/images/candidates.json', 'utf8'))[id] ?? [];
    if (!candidates.length) layers.push({ input: label('NO CANDIDATES', 140, 20, 11), left: 10, top: y + 60 });
    for (const [i, candidate] of candidates.entries()) {
      const thumb = await sharp(candidate.file).resize(106, 82, { fit: 'contain', background: '#f3f0eb' }).png().toBuffer();
      const x = left + i * cellWidth;
      layers.push({ input: thumb, left: x, top: y + 5 });
      layers.push({ input: label(`${i}: ${candidate.title.replace(/^File:/, '').slice(0, 15)}`, 110, 19, 10), left: x, top: y + 88 });
    }
  }
  await sharp({ create: { width, height: Math.max(rowHeight, rows.length * rowHeight), channels: 3, background: '#fffdfa' } })
    .composite(layers).png().toFile(out);
}

export async function candidatesSheet(only) {
  const rows = selectRows(m1Descriptors(), only);
  mkdirSync('.cache/images', { recursive: true });
  await composeCandidateRows(rows, '.cache/images/contact-candidates.png');
  for (let i = 0; i < rows.length; i += 10)
    await composeCandidateRows(rows.slice(i, i + 10), `.cache/images/contact-candidates-${Math.floor(i / 10) + 1}.png`);
  process.stdout.write(`Wrote candidate sheet and ${Math.ceil(rows.length / 10)} review pages.\n`);
}

export async function tokensSheet() {
  const rows = m1Descriptors();
  const manifest = JSON.parse(readFileSync('src/data/images.json', 'utf8')); // a project-made token has its own file name
  const cols = 8, cell = 140, height = Math.ceil(rows.length / cols) * cell;
  const layers = [];
  for (const [i, { id }] of rows.entries()) {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell;
    layers.push({ input: await sharp(`public${manifest[id].src}`).resize(106, 106).png().toBuffer(), left: x + 17, top: y + 4 });
    layers.push({ input: label(id, cell - 8, 20, 12), left: x + 5, top: y + 113 });
  }
  mkdirSync('.cache/images', { recursive: true });
  await sharp({ create: { width: cols * cell, height, channels: 3, background: '#fffdfa' } })
    .composite(layers).png().toFile('.cache/images/contact-tokens.png');
  process.stdout.write('Wrote .cache/images/contact-tokens.png\n');
}

const mode = process.argv[2];
if (mode === 'candidates') await candidatesSheet(onlyArg(process.argv));
else if (mode === 'tokens') await tokensSheet();
else if (process.argv[1]?.endsWith('contact-sheet.mjs')) throw new Error('Usage: node scripts/images/contact-sheet.mjs candidates|tokens');
