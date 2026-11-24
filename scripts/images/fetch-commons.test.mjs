import test from 'node:test';
import assert from 'node:assert/strict';
import { candidates, candidateByTitle } from './fetch-commons.mjs';

test('Commons results keep only usable, credited open-license bitmap thumbnails', async () => {
  const item = (title, license, mime = 'image/jpeg') => ({ title, imageinfo: [{ mime, thumburl: 'https://upload.wikimedia.org/x.jpg',
    descriptionurl: `https://commons.wikimedia.org/wiki/${title}`, extmetadata: {
      Artist: { value: '<a>Jane Doe</a>' }, LicenseShortName: { value: license }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' },
    } }] });
  const fetchFn = async (url) => {
    assert.equal(new URL(url).searchParams.get('iiurlwidth'), '480'); // Commons returns a 500 px pregenerated thumbnail.
    return { ok: true, json: async () => ({ query: { pages: {
    1: item('File:Open.jpg', 'CC BY 4.0'), 2: item('File:Closed.jpg', 'All rights reserved'),
    3: item('File:Vector.svg', 'CC0', 'image/svg+xml'),
  } } }) };
  };
  const rows = await candidates('lemon', fetchFn);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { title: 'File:Open.jpg', thumb: 'https://upload.wikimedia.org/x.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Open.jpg', author: 'Jane Doe',
    license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' });
});

test('a picked Commons file can be fetched by stable title without search order', async () => {
  const fetchFn = async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('titles'), 'File:Chosen lemon.jpg');
    assert.equal(params.get('iiurlwidth'), '480');
    return { ok: true, json: async () => ({ query: { pages: { 1: {
      title: 'File:Chosen lemon.jpg', imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/chosen.jpg',
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:Chosen_lemon.jpg', extmetadata: {
          Artist: { value: 'Jane Doe' }, LicenseShortName: { value: 'CC BY 4.0' },
          LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' },
        } }],
      } } } }) };
  };
  const picked = await candidateByTitle('File:Chosen lemon.jpg', fetchFn);
  assert.equal(picked.title, 'File:Chosen lemon.jpg');
  assert.equal(picked.author, 'Jane Doe');
  assert.equal(picked.license, 'CC BY 4.0');
});
