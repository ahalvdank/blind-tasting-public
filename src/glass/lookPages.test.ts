import { LOOK_PAGES, layoutPage, lookPageFor } from './lookPages';

/** Georgia averages a little over half an em per character; close enough to check wrapping and fit. */
const measure = (text: string, font: string) => text.length * 0.55 * Number(/(\d+)px/.exec(font)![1]);

test('the page changes between rounds: every page turns up across seeds', () => {
  expect(new Set(Array.from({ length: 20 }, (_, seed) => lookPageFor(seed).id))).toEqual(new Set(LOOK_PAGES.map((p) => p.id)));
  expect(lookPageFor(7)).toBe(lookPageFor(7)); // the same round always shows the same page
});

test.each(LOOK_PAGES.map((p) => [p.id, p] as const))('%s fits the page in readable type, with nothing cut', (_id, page) => {
  const { lines, bodySize } = layoutPage(page, 1024, 824, measure);
  expect(bodySize).toBeGreaterThanOrEqual(24);
  const printed = lines.map((l) => l.text).join(' ');
  for (const paragraph of page.paragraphs) for (const word of paragraph.split(' ')) expect(printed).toContain(word);
  const body = lines.filter((l) => l.font === `${bodySize}px Georgia, serif`);
  const footerTop = Math.min(...lines.filter((l) => l.font.startsWith('italic 21px')).map((l) => l.y));
  expect(Math.max(...body.map((l) => l.y))).toBeLessThan(footerTop - 21);
  for (const line of lines) expect(measure(line.text, line.font)).toBeLessThanOrEqual(1024 - 2 * 48 + 1);
});

test('the Easter eggs are there: the folio is the perfect score, and the pages refer to each other', () => {
  expect(LOOK_PAGES.every((p) => p.folio === '24')).toBe(true);
  const almanack = LOOK_PAGES.find((p) => p.id === 'almanack')!.paragraphs.join(' ');
  expect(almanack).toContain('Fortunato');
  expect(almanack).toContain('Luchesi');
});
