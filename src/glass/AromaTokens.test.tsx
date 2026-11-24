import { fireEvent, render } from '@testing-library/react';
import { log } from '../debug/eventLog';
import { AromaTokens } from './AromaTokens';
import type { AromaReveal } from '../round/types';
const r = (descriptor: string, step: 0 | 1 | 2 | 3): AromaReveal => ({ descriptor, step, stage: 'primary', prevalence: 'common', threshold: 1, genericCap: false, wait: 0 });
test('renders nothing for hidden aromas and one wrapper per visible aroma, with its step', () => {
  const { container } = render(<AromaTokens list="white" reveals={[r('lemon', 0), r('apple', 1), r('grass', 2), r('flint', 3)]} />);
  expect([...container.querySelectorAll('[data-step]')].map((e) => e.getAttribute('data-step'))).toEqual(['1', '2', '3']);
});
test('generic aromas collapse to one nonspecific tile per category', () => {
  const { container } = render(<AromaTokens list="white" reveals={[r('lemon', 1), r('grapefruit', 1), r('apple', 1)]} />);
  expect(container.querySelectorAll('[data-generic-category="citrus-fruit"]')).toHaveLength(1);
  expect(container.querySelectorAll('[data-token]')).toHaveLength(2);
  expect(container.querySelector('[data-generic-category="citrus-fruit"] img')?.getAttribute('src')).not.toBe('/aromas/lemon.webp');
});
test('muted token can be held or focused sharp, then returns to a readable subdued state', () => {
  log.clear();
  const { container } = render(<AromaTokens list="white" reveals={[r('flint', 3)]} />);
  const tile = container.querySelector('[data-step="3"]') as HTMLButtonElement;
  expect(tile).toHaveAttribute('data-inspecting', 'false');
  fireEvent.pointerDown(tile);
  expect(tile).toHaveAttribute('data-inspecting', 'true');
  fireEvent.pointerUp(tile);
  expect(tile).toHaveAttribute('data-inspecting', 'false');
  fireEvent.focus(tile);
  expect(tile).toHaveAttribute('data-inspecting', 'true');
  fireEvent.blur(tile);
  expect(tile).toHaveAttribute('data-inspecting', 'false');
  expect(log.entries().filter((entry) => entry.msg === 'aroma-recheck')).toHaveLength(2);
  expect(tile).toHaveAttribute('aria-label', 'Inspect aroma image');
});
test('no descriptor words reach the DOM (images only)', () => {
  const { container } = render(<AromaTokens list="white" reveals={[r('lemon', 2), r('grapefruit', 1)]} />);
  expect(container.textContent).toBe('');
  for (const el of container.querySelectorAll('img')) expect(el.getAttribute('alt')).toBe('');
});

describe('first-sniff category hint', () => {
  const srcs = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-generic-category] img')].map((el) => el.getAttribute('src')).sort();

  test('before any swirl the generic cue is a nonspecific blob with no photos', () => {
    const { container } = render(<AromaTokens list="white" reveals={[r('lemon', 1)]} categoryHints={false} />);
    expect(srcs(container)).toEqual([]);
  });

  test('after a swirl it shows the category cluster, the same whichever member the wine holds', () => {
    const lemon = render(<AromaTokens list="white" reveals={[r('lemon', 1)]} categoryHints />);
    const lemonSrcs = srcs(lemon.container);
    lemon.unmount();
    const grapefruit = render(<AromaTokens list="white" reveals={[r('grapefruit', 1)]} categoryHints />);
    expect(lemonSrcs).toEqual(['/aromas/grapefruit.webp', '/aromas/lemon.webp', '/aromas/lime.webp']);
    expect(srcs(grapefruit.container)).toEqual(lemonSrcs); // a hint at the category, never at the descriptor
    expect(grapefruit.container.textContent).toBe('');
  });
});

describe('a fault masks the fruit', () => {
  const ONE_LEVEL_PX = 3 * 16 / 9; // one aroma-intensity level is three positions
  const width = (el: Element | null) => parseFloat((el as HTMLElement).style.width);
  test('masked fruit shows one intensity level smaller than the fault and the rest', () => {
    const { container } = render(<AromaTokens list="red" intensityPos={6} masked={new Set(['plum'])}
      reveals={[r('wet-cardboard', 2), r('plum', 2), r('vanilla', 2)]} />);
    const [cardboard, plum, vanilla] = [...container.querySelectorAll('[data-step="2"]')];
    expect(width(cardboard!.querySelector('[data-token]'))).toBeCloseTo(width(vanilla!.querySelector('[data-token]')), 5);
    expect(width(cardboard!.querySelector('[data-token]')) - width(plum!.querySelector('[data-token]'))).toBeCloseTo(ONE_LEVEL_PX, 5);
    expect(plum!.getAttribute('data-masked')).toBe('true');
    expect(cardboard!.getAttribute('data-masked')).toBeNull();
  });
  test('the smaller size holds through the generic and muted steps, and never goes below the Muted size', () => {
    const { container } = render(<AromaTokens list="red" intensityPos={1} masked={new Set(['plum', 'prune'])}
      reveals={[r('plum', 1), r('prune', 3), r('vanilla', 3)]} />);
    expect(container.querySelector('[data-generic-category="red-fruit"]')!.getAttribute('data-masked')).toBe('true');
    const muted = [...container.querySelectorAll('.aroma-muted')];
    expect(muted[0]!.getAttribute('data-masked')).toBe('true');
    expect(width(muted[0]!.querySelector('[data-token]'))).toBeCloseTo(28, 5);
    expect(width(muted[1]!.querySelector('[data-token]')) - width(muted[0]!.querySelector('[data-token]'))).toBeCloseTo(16 / 9, 5);
  });
});
