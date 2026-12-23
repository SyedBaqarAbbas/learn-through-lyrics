import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import type { YouTubePlayer } from './features/video/YouTubePlayer';
import { openLesson } from './features/persistence/webProgress';
import App from './App';

vi.mock('./useLessonNavigation', () => ({ useLessonNavigation: () => ['workspace'] }));
vi.mock('./features/persistence/db', () => ({
  getAllProjects: async () => [],
  saveProgress: async () => {},
}));

let media: ComponentProps<typeof YouTubePlayer>;
vi.mock('./features/video/YouTubePlayer', () => ({
  YouTubePlayer: (props: typeof media) => {
    media = props;
    return null;
  },
}));

const player = {
  seekTo: vi.fn(), play: vi.fn(), pause: vi.fn(), setPlaybackRate: vi.fn(),
  getCurrentTime: vi.fn(() => 0), getDuration: () => 60, isReady: () => true,
};

async function renderLesson(startMs = 12000) {
  vi.clearAllMocks();
  player.getCurrentTime.mockReturnValue(0);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  openLesson({
    id: 'lesson', youtubeVideoId: 'abcdefghijk', youtubeUrl: '', title: 'Weather',
    createdAt: '', updatedAt: '',
    tracks: [{
      id: 'track', languageCode: 'en', languageName: 'English', filename: 'weather.csv', format: 'csv',
      cues: [{ id: 'rain', index: 0, startMs, endMs: 18000, text: 'Rain falls', normalizedText: 'rain falls' }],
    }],
  });
  await act(async () => { render(<App />); });
}

const start = () => screen.queryByRole('button', { name: /play first line/i });

it.each(['multiple choice', 'typing'])('starts paused %s at the first line', async mode => {
  await renderLesson();
  act(() => media.onReady?.(player));
  const tab = screen.getByRole('button', { name: new RegExp(mode, 'i') });
  tab.focus();
  fireEvent.click(tab);
  expect(start()).toBeEnabled();
  expect(screen.queryByText(/waiting/i)).toBeNull();
  expect(screen.queryByRole('button', { name: /replay/i })).toBeNull();
  if (mode === 'typing') fireEvent.keyDown(document.activeElement!, { code: 'Space', key: ' ' });
  else fireEvent.click(start()!);
  expect(player.seekTo).toHaveBeenCalledWith(12);
  expect(player.play).toHaveBeenCalledTimes(1);
  player.getCurrentTime.mockReturnValue(12);
  act(() => media.onStateChange?.('playing'));
  expect(await screen.findByRole('button', { name: /replay/i })).toBeVisible();
});

it('distinguishes loading, a playing intro and an unavailable video', async () => {
  await renderLesson();
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  expect(screen.getByText(/loading video/i)).toBeVisible();
  expect(start()).toBeNull();
  act(() => media.onReady?.(player));
  act(() => media.onStateChange?.('buffering'));
  expect(screen.getByText(/loading video/i)).toBeVisible();
  act(() => media.onStateChange?.('playing'));
  expect(screen.getByText(/waiting for the first line/i)).toBeVisible();
  act(() => media.onStateChange?.('paused'));
  expect(start()).toBeEnabled();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  act(() => media.onError?.('Video unavailable'));
  log.mockRestore();
  expect(screen.getByText(/video unavailable/i)).toBeVisible();
  expect(start()).toBeNull();
  expect(player.play).not.toHaveBeenCalled();
});

it('keeps the question visible when the first line starts at zero', async () => {
  await renderLesson(0);
  act(() => media.onReady?.(player));
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  expect(screen.getByText('Select an option to proceed')).toBeVisible();
  fireEvent.click(start()!);
  expect(player.seekTo).toHaveBeenCalledWith(0);
  expect(start()).toBeEnabled();
  act(() => media.onStateChange?.('playing'));
  expect(screen.getByRole('button', { name: /replay/i })).toBeVisible();
});
