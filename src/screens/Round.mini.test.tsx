import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app/App';

type GlassProps = { mini?: boolean; getLive: () => unknown; swirlCount: number };
const mounted: GlassProps[] = [];
vi.mock('../glass/GlassCanvas', () => ({
  GlassCanvas: (props: GlassProps) => { mounted.push(props); return <canvas className="glass-canvas" />; },
}));

test('the mini glass on the sheet is live: same motion input and swirl count as the full glass', async () => {
  window.history.replaceState(null, '', '/?manual=1&wine=sancerre&seed=3');
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
  await userEvent.click(screen.getByRole('button', { name: 'Show sheet' }));
  const full = mounted.filter((p) => !p.mini).at(-1)!;
  const mini = mounted.filter((p) => p.mini).at(-1)!;
  expect(mini.getLive).toBe(full.getLive);
  expect(mini.swirlCount).toBe(full.swirlCount);
});
