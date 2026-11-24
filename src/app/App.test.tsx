import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import images from '../data/images.json';
import { log } from '../debug/eventLog';

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Blind tasting' })).toBeInTheDocument();
});

test('Photo credits opens a row for every sourced token and returns home', () => {
  window.history.replaceState(null, '', '/');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Photo credits' }));
  expect(screen.getByRole('heading', { name: 'Photo credits' })).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(Object.keys(images).filter((id) => !id.startsWith('category:')).length);
  fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
  expect(screen.getByRole('heading', { name: 'Blind tasting' })).toBeInTheDocument();
});

test('glass preview route exposes motion permission and manual tilt through the same input', () => {
  window.history.pushState({}, '', '/?preview=glass&wine=rioja-gran-reserva&seed=2');
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Color & clarity' })).toBeInTheDocument();
  expect(screen.getByTestId('glass-proof')).toHaveAttribute('data-wine', 'rioja-gran-reserva');
  expect(screen.getByRole('slider', { name: 'Tilt' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Enable motion' })).toBeInTheDocument();
  expect(screen.getByTestId('proof-motion-status')).toHaveTextContent(/slider or enable iPhone motion/i);
  window.history.pushState({}, '', '/');
});

test('glass preview can switch among all four M1 wines without leaving the proof', () => {
  window.history.pushState({}, '', '/?preview=glass&wine=sancerre&seed=42');
  render(<App />);
  expect(screen.getAllByRole('button', { name: /^Preview / })).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Preview Champagne' }));
  expect(screen.getByTestId('glass-proof')).toHaveAttribute('data-wine', 'champagne-nv');
  expect(window.location.search).toContain('wine=champagne-nv');
  window.history.pushState({}, '', '/');
});

test('sheet preview route renders the WP sections', () => {
  window.history.pushState({}, '', '/?preview=sheet&wine=sancerre');
  render(<App />);
  expect(screen.getByRole('heading', { name: /Visual/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit sheet' })).toBeInTheDocument();
  window.history.pushState({}, '', '/');
});

test('debug query opens the overlay and cue check, then returns home', () => {
  window.history.pushState({}, '', '/?debug=1');
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Diagnostics' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cue check' }));
  expect(screen.getByRole('heading', { name: 'Cue check' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close cue check' }));
  expect(screen.getByRole('heading', { name: 'Blind tasting' })).toBeInTheDocument();
  window.history.pushState({}, '', '/');
});

test('holding the Home title for 800 ms opens diagnostics', () => {
  window.history.pushState({}, '', '/');
  vi.useFakeTimers();
  try {
    render(<App />);
    const title = screen.getByRole('heading', { name: 'Blind tasting' });
    fireEvent.pointerDown(title);
    act(() => vi.advanceTimersByTime(799));
    expect(screen.queryByRole('heading', { name: 'Diagnostics' })).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('heading', { name: 'Diagnostics' })).toBeInTheDocument();
  } finally { vi.useRealTimers(); }
});
test('a blocked localStorage getter warns the user and logs the failure', () => {
  window.history.replaceState(null, '', '/');
  const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
  log.clear();
  try {
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent(/progress.*not.*saved/i);
    expect(log.entries().some((entry) => entry.kind === 'warn' && entry.msg.includes('localStorage'))).toBe(true);
  } finally { storage.mockRestore(); }
});
test('a storage write failure warns the user that round progress is not saved', async () => {
  window.history.replaceState(null, '', '/?manual=1');
  const storage = vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
    getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {},
  } as unknown as Storage);
  try {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
    expect(await screen.findByText(/progress.*not.*saved/i)).toHaveAttribute('role', 'status');
  } finally {
    storage.mockRestore();
    window.history.replaceState(null, '', '/');
  }
});
