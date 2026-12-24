import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getProgress, saveProgress } from '../features/persistence/db';
import { TvApp } from './main';

vi.mock('react-dom/client', async importOriginal => ({
  ...await importOriginal<typeof import('react-dom/client')>(),
  createRoot: () => ({ render: vi.fn() }),
}));
vi.mock('./train.mp3?inline', () => ({ default: 'data:audio/wav;base64,' }));
vi.mock('../features/persistence/db', async importOriginal => ({
  ...await importOriginal<typeof import('../features/persistence/db')>(),
  getAllProjects: async () => [], getProgress: vi.fn(), saveProgress: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

it('keeps the illustrated starter and resumes question three with 20 points offline', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.mocked(getProgress).mockImplementation(async () => structuredClone(vi.mocked(saveProgress).mock.calls.at(-1)?.[0]));

  const { container } = render(<TvApp/>);
  const card = () => container.querySelector('.feature')!;
  expect(card()).toHaveClass('starter');
  const description = 'English · 6 lines · 22 seconds';
  expect(card()).toHaveTextContent(description);
  const button = (name: string) => screen.findByRole('button', { name });
  // Opening reads progress asynchronously. Flush the recording's connection
  // effect before switching modes or advancing the playback clock.
  async function openLesson(name: string) {
    const trigger = await button(name);
    await act(async () => { fireEvent.click(trigger); });
  }
  await openLesson('Open lesson');
  fireEvent.click(await button('Quiz'));
  expect(play).toHaveBeenCalledTimes(1);
  const audio = container.querySelector('audio')!;
  vi.useFakeTimers();
  fireEvent.play(audio);
  for (const [answer, time] of [['train', 4.42], ['pink', 8.39]] as const) {
    const choice = screen.getByRole('button', { name: answer });
    expect(choice).toBeEnabled();
    fireEvent.click(choice);
    expect(screen.getByText('Correct!')).toBeVisible();
    audio.currentTime = time;
    act(() => vi.advanceTimersByTime(100));
  }
  vi.useRealTimers();
  expect(screen.getByText(/Question 3\/6/)).toBeVisible();
  fireEvent.keyDown(window, { key: 'Escape' });
  await screen.findByText('Continue learning');
  expect(card()).toHaveTextContent('The Last Train');
  expect(card()).toHaveTextContent(description);
  expect(card()).not.toHaveTextContent('train.csv');
  expect(card()).toHaveClass('starter');
  expect(card()).toHaveTextContent('Quiz · Question 3 of 6');
  await openLesson('Continue');
  expect(await screen.findByText(/Question 3\/6/)).toBeVisible();
  expect(screen.getByText('20 pts')).toBeVisible();
});

it('returns focus to Add lesson and moves left to Open lesson', async () => {
  const view = render(<TvApp/>);
  const add = () => screen.getByRole('button', { name: 'Add lesson' });
  fireEvent.click(add());
  await screen.findByRole('heading', { name: 'Add a lesson' });
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(add()).toHaveFocus();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByRole('button', { name: 'Open lesson' })).toHaveFocus();
  view.unmount();
});
