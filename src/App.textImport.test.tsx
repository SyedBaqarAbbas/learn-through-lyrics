import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import * as db from './features/persistence/db';
import { useLearningStore } from './stores/useLearningStore';

vi.mock('./features/video/YouTubePlayer', () => ({
  YouTubePlayer({ onError }: { onError: (message: string) => void }) {
    useEffect(() => queueMicrotask(() => onError('Offline')), [onError]);
    return null;
  },
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useLearningStore.setState(useLearningStore.getInitialState());
});

it('cancels subtitle import back to offline practice before and after Continue', async () => {
  vi.stubGlobal('scrollTo', vi.fn());
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 120, 300, 200));
  vi.spyOn(db, 'getAllProjects').mockResolvedValue([{
    id: 'weather', title: 'Weather', youtubeVideoId: 'abcdefghijk', youtubeUrl: '',
    createdAt: '', updatedAt: '',
    tracks: [{
      id: 'track', languageCode: 'en', languageName: 'English', filename: 'weather.csv', format: 'csv',
      cues: ['rain', 'clouds', 'sunshine'].map((text, index) => ({
        id: 'line-' + index, index, startMs: index * 6000, endMs: (index + 1) * 6000,
        text, normalizedText: text,
      })),
    }],
  }]);
  vi.spyOn(db, 'saveProject').mockResolvedValue(undefined);
  let progress: db.SavedProjectProgress | undefined;
  vi.spyOn(db, 'getProgress').mockImplementation(async () => progress);
  vi.spyOn(db, 'saveProgress').mockImplementation(async saved => { progress = saved; });

  render(<App />);
  const click = async (name: string | RegExp) => {
    const button = await screen.findByRole('button', { name });
    await act(async () => { fireEvent.click(button); });
  };
  await click(/^Open Weather/);
  await click('Practice text');
  await click(/^\d\s*rain$/i);
  const score = useLearningStore.getState().score;
  expect(score).toBeGreaterThan(0);

  for (const resumed of [false, true]) {
    if (resumed) {
      await click('Home');
      await screen.findByRole('searchbox');
      expect(progress?.completedCueIds).toEqual(['line-0']);
      fireEvent.click(await screen.findByText('Continue'));
      await click('Practice text');
    }
    expect(screen.getByText('Question 2 of 3')).toBeVisible();
    await click('Import Subtitles');
    const picker = screen.getByLabelText(/Choose a CSV/);
    expect(screen.queryByText('Offline')).toBeNull();
    if (resumed) {
      const file = new File(['invalid'], 'weather.vtt');
      fireEvent.change(picker, { target: { files: [file] } });
      expect(await screen.findByText(/Missing WEBVTT header/)).toBeVisible();
    }
    await click('Cancel');
    expect(await screen.findByText('Question 2 of 3')).toBeVisible();
    expect(useLearningStore.getState().completedCueIds).toEqual(new Set(['line-0']));
    expect(useLearningStore.getState().score).toBe(score);
  }

  await click('Import Subtitles');
  const replacement = new File(['1\n00:00:01,000 --> 00:00:05,000\nClouds gather'], 'forecast.srt');
  fireEvent.change(screen.getByLabelText(/Choose a CSV/), { target: { files: [replacement] } });
  expect(await screen.findByText('Question 1 of 1')).toBeVisible();
  expect(screen.getByText(/Text only/)).toBeVisible();
  expect(useLearningStore.getState().project?.tracks[0].filename).toBe('forecast.srt');
}, 15000);
