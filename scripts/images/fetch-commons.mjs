import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { m1Descriptors, onlyArg, selectRows } from './m1-descriptors.mjs';

const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'blind-tasting-dev/0.1 (https://github.com/ahalvdank/blind-tasting)';
const OK_LICENSE = /^(CC0|Public domain|CC BY(-SA)? ?\d(\.\d)?)/i;
const INDEX = '.cache/images/candidates.json';
const PICKS = 'scripts/images/picks.json';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function request(url, fetchFn = fetch) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetchFn(url, { headers: { 'User-Agent': UA } });
    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) return response;
    await sleep(1500 * 2 ** attempt);
  }
  throw new Error('unreachable');
}

function plain(html) {
  return String(html).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).trim();
}

function usable(pages) {
  return Object.values(pages).map((p) => ({ title: p.title, info: p.imageinfo?.[0] }))
    .filter((c) => c.info && /image\/(jpeg|png)/.test(c.info.mime) && c.info.thumburl &&
      OK_LICENSE.test(c.info.extmetadata?.LicenseShortName?.value ?? ''))
    .map((c) => ({
      title: c.title, thumb: c.info.thumburl, sourceUrl: c.info.descriptionurl,
      author: plain(c.info.extmetadata?.Artist?.value ?? 'Unknown') || 'Unknown',
      license: plain(c.info.extmetadata.LicenseShortName.value),
      licenseUrl: c.info.extmetadata?.LicenseUrl?.value ?? '',
    }));
}

export async function candidates(term, fetchFn = fetch) {
  const q = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '15',
    gsrsearch: `${term} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', iiurlwidth: '480', origin: '*' });
  const res = await request(`${API}?${q}`, fetchFn);
  if (!res.ok) throw new Error(`Commons search failed for "${term}": ${res.status}`);
  return usable((await res.json()).query?.pages ?? {}).slice(0, 6);
}

export async function candidateByTitle(title, fetchFn = fetch) {
  const q = new URLSearchParams({ action: 'query', format: 'json', titles: title,
    prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
    iiurlwidth: '480', origin: '*' });
  const res = await request(`${API}?${q}`, fetchFn);
  if (!res.ok) throw new Error(`Commons file lookup failed for "${title}": ${res.status}`);
  const picked = usable((await res.json()).query?.pages ?? {}).find((item) => item.title === title);
  if (!picked) throw new Error(`Commons file is unavailable or not open licensed: ${title}`);
  return picked;
}

async function thumbnail(url, path) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(parsed.hostname))
    throw new Error(`Unexpected thumbnail host: ${url}`);
  const res = await request(url);
  if (!res.ok) throw new Error(`Thumbnail failed: ${res.status} ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > 2_000_000) throw new Error(`Thumbnail too large: ${url}`);
  writeFileSync(path, bytes);
}

export async function fetchAll(only) {
  mkdirSync('.cache/images/candidates', { recursive: true });
  const saved = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : {};
  const picks = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : {};
  const rows = selectRows(m1Descriptors(), only);
  for (const [i, { id, term }] of rows.entries()) {
    const selected = picks[id];
    const cached = selected ? saved[id]?.filter((c) => c.title === selected) : saved[id];
    if (cached?.length && cached.every((c) => existsSync(c.file) &&
      (selected || Number(c.thumb.match(/\/(\d+)px-/)?.[1]) <= 512))) {
      process.stdout.write(`${i + 1}/${rows.length} ${id}: cached ${saved[id].length}\n`);
      continue;
    }
    const found = selected ? [await candidateByTitle(selected)] : await candidates(term);
    const directory = `.cache/images/candidates/${id}`;
    mkdirSync(directory, { recursive: true });
    const kept = saved[id] ?? [];
    for (const item of found) {
      const file = kept.find((c) => c.title === item.title)?.file ?? `${directory}/${kept.length}.jpg`;
      try {
        await thumbnail(item.thumb, file);
        const index = kept.findIndex((c) => c.title === item.title);
        if (index === -1) kept.push({ ...item, file });
        else kept[index] = { ...item, file };
      }
      catch (error) { process.stderr.write(`${id}: ${error.message}\n`); }
    }
    saved[id] = kept;
    writeFileSync(INDEX, `${JSON.stringify(saved, null, 2)}\n`);
    process.stdout.write(`${i + 1}/${rows.length} ${id}: ${kept.length} candidates${kept.length ? '' : ' — SEARCH AGAIN'}\n`);
    await sleep(500);
  }
  return saved;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  fetchAll(onlyArg(process.argv)).catch((error) => { console.error(error); process.exitCode = 1; });
}
