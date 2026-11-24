import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { CueCheck } from './CueCheckView';
import { createEventLog } from './eventLog';

// jsdom has no WebGL; the stub stands in for a glass that draws its first frame on mount, or on demand.
const pendingReady: (() => void)[] = [];
let drawOnMount = true;
vi.mock('../glass/GlassCanvas', () => ({
  GlassCanvas: ({ onReady }: { onReady?: () => void }) => {
    useEffect(() => { if (drawOnMount) onReady?.(); else if (onReady) pendingReady.push(onReady); }, [onReady]);
    return <canvas data-renderer="webgl" />;
  },
}));

beforeEach(() => { drawOnMount = true; pendingReady.length = 0; });

test('blind cue check shows two unlabeled values and advances after an A/B choice', async () => {
  render(<CueCheck log={createEventLog()} onClose={vi.fn()} seed={1} />);
  expect(screen.getByRole('heading', { name: 'Cue check' })).toBeInTheDocument();
  expect(screen.getByText('Which is higher?')).toBeInTheDocument();
  expect(screen.getByText('1 / 96')).toBeInTheDocument();
  expect(screen.queryByText(/position [0-9]/i)).toBeNull();
  expect(document.querySelectorAll('[data-cue-renderer="webgl"] canvas[data-renderer="webgl"]')).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'A' }));
  expect(screen.getByText('2 / 96')).toBeInTheDocument();
});

test('a color trial cannot be answered until both glasses have drawn', async () => {
  drawOnMount = false;
  render(<CueCheck log={createEventLog()} onClose={vi.fn()} seed={1} />);
  const a = screen.getByRole('button', { name: 'A' });
  const b = screen.getByRole('button', { name: 'B' });
  expect(pendingReady).toHaveLength(2);
  expect(a).toBeDisabled();
  expect(b).toBeDisabled();
  act(() => pendingReady[0]!());
  expect(a).toBeDisabled();
  act(() => pendingReady[1]!());
  expect(a).toBeEnabled();
  expect(b).toBeEnabled();
  await userEvent.click(a);
  expect(screen.getByText('2 / 96')).toBeInTheDocument();
  // The next trial mounts fresh glasses, so it waits for their first frames again.
  expect(pendingReady).toHaveLength(4);
  expect(screen.getByRole('button', { name: 'A' })).toBeDisabled();
});
