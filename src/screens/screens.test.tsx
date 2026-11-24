import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app/App';

test('Start tasting in manual mode shows the glass, the manual tray, and the sheet toggle', async () => {
  window.history.replaceState(null, '', '/?manual=1&wine=sancerre&seed=3');
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
  expect(await screen.findByRole('button', { name: 'Swirl' })).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Tilt' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Show sheet' }));
  expect(screen.getByRole('heading', { name: /Visual/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Expand glass' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit sheet' })).toBeInTheDocument();
});
test('results label the practice score and separate the self-graded point', async () => {
  window.history.replaceState(null, '', '/?manual=1&wine=tawny-10&seed=3');
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Show sheet' }));
  await userEvent.click(screen.getByRole('button', { name: 'Submit sheet' }));
  await userEvent.click(screen.getByRole('button', { name: 'Confirm submit' }));
  expect(await screen.findByRole('heading', { name: 'Practice score' })).toBeInTheDocument();
  expect(screen.getByText('0 / 24')).toBeInTheDocument();
  expect(screen.getByText('+ 0 self-graded')).toBeInTheDocument();
});
test('landscape shows the rotate prompt', () => {
  window.matchMedia = ((q: string) => ({ matches: q.includes('landscape'), addEventListener() {}, removeEventListener() {} })) as never;
  render(<App />);
  expect(screen.getByText('Rotate your phone to portrait')).toBeInTheDocument();
});

describe('a round in progress after a reload', () => {
  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/?manual=1&wine=sancerre&seed=3'); });

  test('Home offers Resume, which continues the same round', async () => {
    const first = render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Swirl' }));
    first.unmount(); // a reload: storage survives, the app starts again
    render(<App />);
    expect(screen.getByText(/round in progress/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start tasting' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Resume round' }));
    expect(await screen.findByRole('button', { name: 'Swirl' })).toBeInTheDocument();
  });

  test('Start a new round asks before discarding the one in progress', async () => {
    const first = render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
    first.unmount();
    render(<App />);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole('button', { name: 'Start a new round' }));
    expect(screen.getByRole('button', { name: 'Resume round' })).toBeInTheDocument(); // declined: nothing lost
    await userEvent.click(screen.getByRole('button', { name: 'Start a new round' }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Resume round' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Start tasting' })).toBeInTheDocument();
    confirm.mockRestore();
  });

  test('End round asks first, then returns Home with nothing to resume', async () => {
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(await screen.findByRole('button', { name: 'End round' }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start tasting' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume round' })).toBeNull();
    confirm.mockRestore();
  });
});

test('submitting from a focused text field hands focus to the confirm button', async () => {
  // On an iPhone a focused field means the keyboard is up; the dialog must not open behind or off it.
  window.history.replaceState(null, '', '/?manual=1&wine=sancerre&seed=3');
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Start tasting' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Show sheet' }));
  const comments = screen.getByPlaceholderText('Your reasoning, in your own words');
  await userEvent.type(comments, 'Brick rim, dill');
  expect(comments).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Submit sheet' }));
  expect(screen.getByRole('button', { name: 'Confirm submit' })).toHaveFocus();
});
