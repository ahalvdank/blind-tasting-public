/**
 * The printed page seen through the wine during Look. Andrew (2026-09-29) asked for something funny or
 * wine-related, changing between rounds, with Easter eggs. The Wine Bible is under copyright, so the pages are
 * public-domain literature (Poe, 1846) and an original mock almanac that quotes public-domain lines.
 */
export interface LookPage { id: string; title: string; subtitle: string; paragraphs: string[]; footer: string; folio: string }

export const LOOK_PAGES: LookPage[] = [
  {
    id: 'amontillado',
    title: 'THE CASK OF AMONTILLADO',
    subtitle: 'Edgar Allan Poe, 1846',
    paragraphs: [
      'The thousand injuries of Fortunato I had borne as I best could, but when he ventured upon insult, I vowed revenge.',
      'He had a weak point—this Fortunato—although in other regards he was a man to be respected and even feared. He prided himself on his connoisseurship in wine.',
      '“My dear Fortunato, you are luckily met. How remarkably well you are looking to-day. But I have received a pipe of what passes for Amontillado, and I have my doubts.”',
      '“Amontillado! A pipe? Impossible! And in the middle of the carnival!”',
      '“Luchesi cannot tell Amontillado from Sherry.”',
      '“A draught of this Medoc will defend us from the damps.”',
      '“I drink,” he said, “to the buried that repose around us.” “And I to your long life.”',
      '“For the love of God, Montresor!” “Yes,” I said, “for the love of God!”',
    ],
    // Easter egg: a taster's note left in the margin, in the app's own vocabulary.
    footer: 'Pencilled in the margin: Medoc. Deep ruby, nose of wet stone and cellar damp. Healthy? Doubtful. Readiness: tired. —F.',
    folio: '24', // the perfect score
  },
  {
    id: 'almanack',
    title: 'THE VINTNER’S ALMANACK FOR 1893',
    subtitle: 'Being a Guide for the Blind Taster, with Useful Maxims',
    paragraphs: [
      'MAXIMS.—Swirl before you speak. Should the wine smell of wet cardboard, blame the cork; of wet dog, look first for the dog.',
      'ON COLOUR.—Tilt the glass over a white page, as you do now. A purple rim is youth, a brick rim is age, and a brown one has waited too long for you.',
      'ON TANNIN.—A tannic wine grips like a new boot; a soft one, like an old slipper.',
      'FROM THE PSALMS.—“And wine that maketh glad the heart of man.”',
      'FROM SIR JOHN FALSTAFF.—“If I had a thousand sons, the first humane principle I would teach them should be, to forswear thin potations and to addict themselves to sack.”',
      'FROM MR. STEVENSON.—“And the wine is bottled poetry.”',
      'LOST, in the catacombs: one Fortunato, in motley. Answers to “Amontillado!” Enquire of Mr. Montresor. (Mr. Luchesi need not apply.)',
      'MONTRESOR’S TROWELS, for every cellar. Masons preferred.',
    ],
    footer: 'Twenty-four points to a perfect sheet; the twenty-fifth is for honesty.',
    folio: '24',
  },
];

/** The round's seed picks the page, so it changes between rounds and a replayed round shows the same one. */
export const lookPageFor = (seed: number): LookPage => LOOK_PAGES[Math.abs(Math.trunc(seed)) % LOOK_PAGES.length]!;

export interface PageLine { text: string; x: number; y: number; font: string; align: 'left' | 'center' }
type Measure = (text: string, font: string) => number;

const MARGIN = 48;
const LEADING = 1.28, PARAGRAPH_GAP = 0.3; // in ems of the body size
const SERIF = 'Georgia, serif';

/**
 * Lays the page out edge to edge (the zoomed view sees a patch of it through the wine), shrinking the body type
 * until every paragraph fits, so no text is ever cut off. `measure` is the canvas's measureText width.
 */
export function layoutPage(page: LookPage, width: number, height: number, measure: Measure): { lines: PageLine[]; bodySize: number } {
  const title = `700 38px ${SERIF}`, subtitle = `italic 26px ${SERIF}`;
  const footerFont = `italic 21px ${SERIF}`, folioFont = `22px ${SERIF}`;
  const bodyTop = MARGIN + 38 + 12 + 26 + 26, bodyBottom = height - MARGIN - 64;
  const wrap = (text: string, font: string) => {
    const out: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, font) > width - 2 * MARGIN) { out.push(line); line = word; } else line = next;
    }
    if (line) out.push(line);
    return out;
  };
  const wrapBody = (size: number) => page.paragraphs.map((p) => wrap(p, `${size}px ${SERIF}`));
  const fits = (body: string[][], size: number) =>
    body.reduce((n, p) => n + p.length, 0) * size * LEADING + (body.length - 1) * size * PARAGRAPH_GAP <= bodyBottom - bodyTop;
  let bodySize = 32, body = wrapBody(bodySize);
  while (bodySize > 18 && !fits(body, bodySize)) body = wrapBody(--bodySize);
  const lines: PageLine[] = [
    { text: page.title, x: width / 2, y: MARGIN + 38, font: title, align: 'center' },
    { text: page.subtitle, x: width / 2, y: MARGIN + 38 + 12 + 26, font: subtitle, align: 'center' },
  ];
  let y = bodyTop + bodySize;
  for (const paragraph of body) {
    for (const text of paragraph) { lines.push({ text, x: MARGIN, y, font: `${bodySize}px ${SERIF}`, align: 'left' }); y += bodySize * LEADING; }
    y += bodySize * PARAGRAPH_GAP;
  }
  wrap(page.footer, footerFont).forEach((text, i) => lines.push({ text, x: MARGIN, y: height - MARGIN - 34 + i * 26, font: footerFont, align: 'left' }));
  lines.push({ text: page.folio, x: width / 2, y: height - 22, font: folioFont, align: 'center' });
  return { lines, bodySize };
}
