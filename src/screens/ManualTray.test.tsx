import { act, fireEvent, render, screen } from '@testing-library/react';
import type { AppStore } from '../app/store';
import { ManualTray, TILT_OVERRIDE_RELEASE_MS } from './ManualTray';

test('tilt slider publishes a manual pose while used in a sensor round', () => {
  const pose = { set: vi.fn(), start: vi.fn(), stop: vi.fn() };
  const store = { pose, player: { play: vi.fn() } } as unknown as AppStore;
  render(<ManualTray store={store} sensorMode />);
  fireEvent.click(screen.getByRole('button', { name: /Manual controls/ }));
  const slider = screen.getByRole('slider', { name: 'Tilt' });
  fireEvent.change(slider, { target: { value: '30' } });
  expect(pose.start).toHaveBeenCalled();
  expect(pose.set).toHaveBeenCalledWith({ rollRad: Math.PI / 6 });
  fireEvent.pointerUp(slider);
  expect(pose.stop).toHaveBeenCalled();
});
test('leaving the glass releases a sensor-round manual tilt override', () => {
  const pose = { set: vi.fn(), start: vi.fn(), stop: vi.fn() };
  const store = { pose, player: { play: vi.fn() } } as unknown as AppStore;
  const view = render(<ManualTray store={store} sensorMode />);
  fireEvent.click(screen.getByRole('button', { name: /Manual controls/ }));
  fireEvent.change(screen.getByRole('slider', { name: 'Tilt' }), { target: { value: '30' } });
  view.unmount();
  expect(pose.stop).toHaveBeenCalled();
});

describe('sensor-round tilt override', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setup = () => {
    const pose = { set: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const store = { pose, player: { play: vi.fn() } } as unknown as AppStore;
    render(<ManualTray store={store} sensorMode />);
    fireEvent.click(screen.getByRole('button', { name: /Manual controls/ }));
    return pose;
  };

  test('releases itself after the slider rests, even when iOS sends no pointerup or blur', () => {
    const pose = setup();
    const slider = screen.getByRole('slider', { name: 'Tilt' });
    fireEvent.change(slider, { target: { value: '30' } });
    vi.advanceTimersByTime(400);
    fireEvent.change(slider, { target: { value: '35' } }); // still moving: the override holds
    vi.advanceTimersByTime(TILT_OVERRIDE_RELEASE_MS - 1);
    expect(pose.stop).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(pose.stop).toHaveBeenCalledTimes(1);
    expect(slider).toHaveValue('0'); // the glass follows the phone again, so the slider shows no stale angle
  });

  test('collapsing the tray releases the override at once', () => {
    const pose = setup();
    fireEvent.change(screen.getByRole('slider', { name: 'Tilt' }), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: /Manual controls/ }));
    expect(pose.stop).toHaveBeenCalled();
  });
});

// Andrew, 2026-10-01: a manual Swirl straightened the glass, then snapped it back to the slider's tilt when the swirl
// ended. A gesture is made with the glass upright, so each button now leaves it upright.
test.each(['Swirl', 'Bring to nose', 'Sip'])('%s resets a manual tilt to upright before it plays', (name) => {
  const order: string[] = [];
  const pose = { set: vi.fn((p) => order.push(`set ${p.rollRad}`)), start: vi.fn(), stop: vi.fn() };
  const store = { pose, player: { play: vi.fn(() => { order.push('play'); return Promise.resolve(); }) } } as unknown as AppStore;
  render(<ManualTray store={store} sensorMode={false} />);
  const slider = screen.getByRole('slider', { name: 'Tilt' });
  fireEvent.change(slider, { target: { value: '30' } });
  fireEvent.click(screen.getByRole('button', { name }));
  expect(slider).toHaveValue('0');
  expect(order.slice(-2)).toEqual(['set 0', 'play']);
});
