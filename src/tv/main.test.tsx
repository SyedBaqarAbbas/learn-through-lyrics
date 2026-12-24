import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

it('keeps the illustrated starter and resumes question three with 20 points offline', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.mocked(getProgress).mockImplementation(async () => structuredClone(vi.mocked(saveProgress).mock.calls.at(-1)?.[0]));

  const { container } = render(<TvApp/>);
  const card = () => container.querySelector('.feature')!;
  expect(card()).toHaveClass('starter');
  const description = 'English · 6 lines · 22 seconds';
  expect(card()).toHaveTextContent(description);
  const button = (name: string) => screen.findByRole('button', { name });
  fireEvent.click(await button('Open lesson'));
  fireEvent.click(await button('Quiz'));
  const audio = container.querySelector('audio')!;
  fireEvent.play(audio);
  for (const [answer, time] of [['train', 4.42], ['pink', 8.39]] as const) {
    await waitFor(() => expect(screen.getByRole('button', { name: answer })).toBeEnabled());
    fireEvent.click(await button(answer));
    audio.currentTime = time;
  }
  await screen.findByText(/Question 3\/6/);
  fireEvent.keyDown(window, { key: 'Escape' });
  await screen.findByText('Continue learning');
  expect(card()).toHaveTextContent('The Last Train');
  expect(card()).toHaveTextContent(description);
  expect(card()).not.toHaveTextContent('train.csv');
  expect(card()).toHaveClass('starter');
  expect(card()).toHaveTextContent('Quiz · Question 3 of 6');
  fireEvent.click(await button('Continue'));
  expect(await screen.findByText(/Question 3\/6/)).toBeVisible();
  expect(screen.getByText('20 pts')).toBeVisible();
});
