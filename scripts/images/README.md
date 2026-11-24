# M1 aroma image sources

`picks.json` records the exact Wikimedia Commons file title selected for each token. Run `node scripts/images/fetch-commons.mjs` to download those source thumbnails into the ignored `.cache/images/` directory, then `node scripts/images/normalize.mjs` to rebuild the WebP tokens and `src/data/images.json` credits. Add `--only=id,id` to any of the three scripts (including `contact-sheet.mjs candidates`) to work on just those descriptors and leave every other token and credit untouched.

The PNGs in `masks/` are foreground cutouts for the selected sources. They keep the subjects on the shared white background during normalization. Forest, grass, and mud intentionally retain their full scenes. If a source photo changes, review its mask and the token contact sheet before publishing the replacement.
