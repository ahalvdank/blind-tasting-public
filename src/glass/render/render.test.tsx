import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { instance } from '../../data/instance';
import { wineProfile } from '../../data/wines';
import { log } from '../../debug/eventLog';
import { GlassCanvas } from '../GlassCanvas';
import { createGlassScene } from './GlassScene';

vi.mock('./GlassScene', () => ({ createGlassScene: vi.fn() }));

const inst = instance(wineProfile('sancerre'), { seed: 4, nowYear: 2026 });
const live = () => ({ rollRad: 0, pitchRad: 0, swirlActive: false, swirlVector: { x: 0, y: 0 } }) as ReturnType<Parameters<typeof GlassCanvas>[0]['getLive']>;

beforeEach(() => { vi.clearAllMocks(); log.clear(); });
/** The glass canvas is deliberately hidden until its first frame, which also empties its accessible name. */
const glassCanvas = () => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.glass-canvas');
  if (!canvas) throw new Error('no glass canvas mounted');
  return canvas;
};
const fakeContext = () => ({ isContextLost: () => false }) as unknown as WebGL2RenderingContext;

test('context loss releases the scene and restoration creates a new one', async () => {
  const dispose = vi.fn();
  const onError = vi.fn();
  vi.mocked(createGlassScene).mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose });
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
  const view = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} onError={onError} />);
  const canvas = glassCanvas();
  await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
  const lost = new Event('webglcontextlost', { cancelable: true });
  fireEvent(canvas, lost);
  expect(lost.defaultPrevented).toBe(true);
  expect(onError).toHaveBeenCalledWith('context-lost');
  await waitFor(() => expect(dispose).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('status')).toHaveTextContent('Glass unavailable');
  fireEvent(canvas, new Event('webglcontextrestored'));
  await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  const glassEvents = log.entries().filter((e) => e.msg === 'glass' && e.kind !== 'fps').map((e) => [e.kind, e.data]);
  expect(glassEvents).toEqual([['error', 'context-lost'], ['info', 'context-restored']]);
  view.unmount();
  expect(dispose).toHaveBeenCalledTimes(2);
  getContext.mockRestore();
});

test('WebGL failure is explicit and leaves the canvas mounted', async () => {
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
  expect(glassCanvas()).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Glass unavailable'));
  expect(createGlassScene).not.toHaveBeenCalled();
  getContext.mockRestore();
});

/** Drives requestAnimationFrame by hand so frame times are exact. */
function manualFrames() {
  const pending: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { pending.push(cb); return pending.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  return {
    step(time: number) { const due = pending.splice(0); for (const cb of due) cb(time); },
    run(from: number, to: number, every = 1000 / 60) { for (let t = from; t <= to; t += every) this.step(t); },
  };
}

describe('GlassCanvas lifecycle', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  test('glass canvases are reused across mounts instead of creating a WebGL context each time', async () => {
    vi.mocked(createGlassScene).mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    const first = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    const canvas = glassCanvas();
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    first.unmount();
    expect(canvas.isConnected).toBe(false);
    const second = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    expect(glassCanvas()).toBe(canvas);
    expect(canvas.dataset.ready).toBeUndefined(); // no state carried over from the previous mount
    second.unmount();
  });

  test('a new wine instance disposes the old scene and hides the glass until its first frame', async () => {
    const frames = manualFrames();
    const disposeFirst = vi.fn();
    vi.mocked(createGlassScene)
      .mockResolvedValueOnce({ render: vi.fn(), resize: vi.fn(), dispose: disposeFirst })
      .mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    const other = instance(wineProfile('rioja-gran-reserva'), { seed: 4, nowYear: 2026 });
    const view = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    frames.run(0, 50);
    expect(glassCanvas().style.visibility).toBe('');
    view.rerender(<GlassCanvas inst={other} getLive={live} swirlCount={0} />);
    expect(disposeFirst).toHaveBeenCalledTimes(1);
    const canvas = glassCanvas();
    expect(canvas.style.visibility).toBe('hidden');
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    frames.run(100, 150);
    expect(canvas.style.visibility).toBe('');
    view.unmount();
  });

  test('a canvas whose scene is still loading is not lent to another glass until the load settles', async () => {
    const dispose = vi.fn();
    let finishLoading: (scene: Awaited<ReturnType<typeof createGlassScene>>) => void = () => {};
    vi.mocked(createGlassScene)
      .mockImplementationOnce(() => new Promise((resolve) => { finishLoading = resolve; }))
      .mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    const loading = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    const busy = glassCanvas();
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    loading.unmount();
    const next = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    expect(glassCanvas()).not.toBe(busy);
    finishLoading({ render: vi.fn(), resize: vi.fn(), dispose });
    await waitFor(() => expect(dispose).toHaveBeenCalledTimes(1));
    next.unmount();
  });

  test('the canvas reports ready once, only after its first frame is drawn', async () => {
    const frames = manualFrames();
    const onReady = vi.fn();
    vi.mocked(createGlassScene).mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} onReady={onReady} />);
    const canvas = glassCanvas();
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(canvas.dataset.ready).toBeUndefined();
    expect(onReady).not.toHaveBeenCalled();
    frames.run(0, 100);
    expect(canvas.dataset.ready).toBe('true');
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  test('a paused glass keeps its scene but draws nothing until it is shown again', async () => {
    const frames = manualFrames();
    const draw = vi.fn();
    vi.mocked(createGlassScene).mockResolvedValue({ render: draw, resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    const view = render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} paused />);
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    frames.run(0, 500);
    expect(draw).not.toHaveBeenCalled();
    view.rerender(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    frames.run(600, 700);
    expect(draw).toHaveBeenCalled();
    expect(createGlassScene).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  test('swirls made while a glass is paused are history there, not new legs', async () => {
    const frames = manualFrames();
    const draw = vi.fn();
    vi.mocked(createGlassScene).mockResolvedValue({ render: draw, resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    const view = render(<GlassCanvas mini inst={inst} getLive={live} swirlCount={1} paused />);
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    frames.run(0, 100);
    view.rerender(<GlassCanvas mini inst={inst} getLive={live} swirlCount={3} paused />); // swirled on the full glass
    frames.run(200, 300);
    view.rerender(<GlassCanvas mini inst={inst} getLive={live} swirlCount={3} />);
    frames.run(400, 500);
    const counts = () => draw.mock.calls.map((call) => call[4] as number);
    expect(new Set(counts())).toEqual(new Set([1])); // the scene never sees a jump, so it spawns no legs
    view.rerender(<GlassCanvas mini inst={inst} getLive={live} swirlCount={4} />); // a swirl while it is shown
    frames.run(600, 700);
    expect(counts().at(-1)).toBe(2);
    view.unmount();
  });

  test('a long frame gap restarts the fps sample instead of diluting it', async () => {
    const frames = manualFrames();
    vi.mocked(createGlassScene).mockResolvedValue({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
    render(<GlassCanvas inst={inst} getLive={live} swirlCount={0} />);
    await waitFor(() => expect(createGlassScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    frames.run(0, 3000); // part of a sample, then the phone locks for a minute
    frames.run(63_000, 69_000);
    const samples = log.entries().filter((e) => e.kind === 'fps').map((e) => e.data as { fps: number; view: string; swirlFraction: number });
    expect(samples.length).toBeGreaterThan(0);
    for (const sample of samples) expect(sample.fps).toBeGreaterThanOrEqual(58);
    expect(samples[0]).toMatchObject({ view: 'full', swirlFraction: 0 });
  });
});
