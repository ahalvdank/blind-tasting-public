import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ScaleInput } from './ScaleInput';
import { AromaPicker } from './AromaPicker';
import { WinePicker } from './WinePicker';
import { LocationPicker } from './LocationPicker';
import { RangeStepper } from './RangeStepper';
import { Sheet } from './Sheet';
import { instance } from '../data/instance';
import { wineProfile } from '../data/wines';
import { EMPTY_ANSWERS } from '../scoring/types';

test('plus/minus: pick Medium then nudge up gives Medium+ (position 4); Low- is impossible', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<ScaleInput scale="acidity" label="Acidity" onChange={onChange} />);
  await userEvent.click(screen.getByRole('radio', { name: 'Medium' }));
  expect(onChange).toHaveBeenLastCalledWith(3);
  rerender(<ScaleInput scale="acidity" label="Acidity" value={3} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Nudge up' }));
  expect(onChange).toHaveBeenLastCalledWith(4);
  rerender(<ScaleInput scale="acidity" label="Acidity" value={0} onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Nudge down' })).toBeDisabled();
});
test('hue offers in-between chips and no nudges', async () => {
  const onChange = vi.fn();
  render(<ScaleInput scale="whiteHue" label="Hue" onChange={onChange} />);
  expect(screen.getAllByRole('radio')).toHaveLength(9);
  expect(screen.queryByRole('button', { name: 'Nudge up' })).toBeNull();
  await userEvent.click(screen.getByRole('radio', { name: 'Greenish–Straw' }));
  expect(onChange).toHaveBeenLastCalledWith(1);
});
test('aroma picker: text only, counter, the 11th tap is refused, deselect frees a slot', async () => {
  let selected: string[] = [];
  const onChange = (ids: string[]) => { selected = ids; rerender(<AromaPicker list="white" selected={selected} onChange={onChange} />); };
  const { container, rerender } = render(<AromaPicker list="white" selected={selected} onChange={onChange} />);
  expect(container.querySelector('img')).toBeNull();
  const names = ['Lemon', 'Lime', 'Apple', 'Pear', 'Peach', 'Apricot', 'Grass', 'Hay', 'Straw', 'Flint', 'Chalk'];
  for (const n of names) await userEvent.click(screen.getByRole('button', { name: n }));
  expect(selected).toHaveLength(10);
  expect(screen.getByText('10 / 10')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('10 marks max');
  await userEvent.click(screen.getByRole('button', { name: 'Lemon' }));
  expect(selected).not.toContain('lemon');
  expect(screen.getByText('9 / 10')).toBeInTheDocument();
});
test('wine search ignores accents', async () => {
  render(<WinePicker onChange={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Search wines'), 'gruner');
  expect(screen.getByRole('option', { name: 'Grüner Veltliner' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Riesling' })).toBeNull();
});
test('wine search keeps the selected wine visible while filtering', async () => {
  const onChange = vi.fn();
  render(<WinePicker value="sauvignon-blanc" onChange={onChange} />);
  await userEvent.type(screen.getByLabelText('Search wines'), 'riesling');
  const select = screen.getByRole('combobox', { name: 'Grape / Wine' });
  expect(select).toHaveValue('sauvignon-blanc');
  expect(within(select).getByRole('option', { name: 'Sauvignon Blanc' })).toBeInTheDocument();
  expect(within(select).getByRole('option', { name: 'Riesling' })).toBeInTheDocument();
});
test('regions follow the country; changing country clears the region', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<LocationPicker country="spain" region="rioja-gran-reserva" onChange={onChange} />);
  const region = screen.getByLabelText('Region');
  expect(within(region).getByRole('option', { name: /Rioja Gran Reserva/ })).toBeInTheDocument();
  expect(within(region).queryByRole('option', { name: /Sancerre/ })).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText('Country'), 'france');
  expect(onChange).toHaveBeenLastCalledWith({ country: 'france', region: undefined });
  rerender(<LocationPicker country="france" onChange={onChange} />);
});
test('vintage span can never exceed 2 years; NV is selectable', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<RangeStepper kind="vintage" value={{ lo: 2020, hi: 2022 }} defaultCenter={2023} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'To: later' }));
  expect(onChange).toHaveBeenLastCalledWith({ lo: 2021, hi: 2023 });
  rerender(<RangeStepper kind="vintage" value={{ lo: 2021, hi: 2023 }} defaultCenter={2023} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'NV' }));
  expect(onChange).toHaveBeenLastCalledWith('NV');
});
test('ABV span is capped at 0.5% and displayed in percent', async () => {
  const onChange = vi.fn();
  render(<RangeStepper kind="abv" value={{ lo: 135, hi: 140 }} defaultCenter={130} onChange={onChange} />);
  expect(screen.getByText('13.5–14.0%')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'To: higher' }));
  expect(onChange).toHaveBeenLastCalledWith({ lo: 136, hi: 141 });
});
test('first stepper touch initializes both bounds to its default center', async () => {
  const onChange = vi.fn();
  render(<RangeStepper kind="vintage" defaultCenter={2023} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'To: later' }));
  expect(onChange).toHaveBeenLastCalledWith({ lo: 2023, hi: 2023 });
});
test('direct vintage entry clamps a two-year span on blur', async () => {
  const onChange = vi.fn();
  render(<RangeStepper kind="vintage" value={{ lo: 2022, hi: 2024 }} defaultCenter={2023} onChange={onChange} />);
  const from = screen.getByLabelText('Vintage from');
  await userEvent.clear(from);
  await userEvent.type(from, '2020');
  await userEvent.tab();
  expect(onChange).toHaveBeenLastCalledWith({ lo: 2020, hi: 2022 });
});
test('the sheet shows sections in exam order and adapts to wine color', () => {
  const white = instance(wineProfile('sancerre'), { seed: 1, nowYear: 2026 });
  const { unmount } = render(<Sheet inst={white} answers={EMPTY_ANSWERS} onChange={vi.fn()} onSubmit={vi.fn()} />);
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.replace(/\s*\(.*\)$/, ''))).toEqual(
    ['Visual', 'Aromatic', 'Aroma components', 'Structure', 'Conclusion']);
  expect(screen.getByRole('radio', { name: 'Watery' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Gooseberry' })).toBeInTheDocument();
  expect(within(screen.getByRole('heading', { name: /Aromatic/ }).parentElement!).getByRole('radiogroup', { name: 'Healthy' })).toBeInTheDocument();
  expect(within(screen.getByRole('radiogroup', { name: 'Tannin' })).getByRole('radio', { name: 'NA' })).toBeInTheDocument(); // tannin NA for whites
  unmount();
  const red = instance(wineProfile('rioja-gran-reserva'), { seed: 1, nowYear: 2026 });
  render(<Sheet inst={red} answers={EMPTY_ANSWERS} onChange={vi.fn()} onSubmit={vi.fn()} />);
  expect(screen.getByRole('radio', { name: 'Opaque' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Leather' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Gooseberry' })).toBeNull();
});
