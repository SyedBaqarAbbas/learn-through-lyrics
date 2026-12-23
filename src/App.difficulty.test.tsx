import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { App } from './App';
import { useLearningStore } from './stores/useLearningStore';
import { captureProgress, openLesson } from './features/persistence/webProgress';
import type { VideoProject } from './types/transcript';

vi.mock('./useLessonNavigation', () => ({ useLessonNavigation: () => ['workspace', vi.fn()] }));
vi.mock('./features/video/YouTubePlayer', () => ({ YouTubePlayer: () => null }));
vi.mock('./features/persistence/db', async importOriginal => ({
  ...await importOriginal<typeof import('./features/persistence/db')>(),
  getAllProjects: async () => [],
  saveProgress: async () => {},
}));

it('keeps an open question through difficulty changes, cancel and resume until the next question', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  const project: VideoProject = {
    id: 'test', youtubeVideoId: 'abcdefghijk', youtubeUrl: '', createdAt: '', updatedAt: '',
    tracks: [{
      id: 'track', languageCode: 'en', languageName: 'English', filename: 'test.csv', format: 'csv',
      cues: ['rain', 'clouds gather', 'sun shines'].map((text, index) => ({
        id: String(index), index, text, normalizedText: text, startMs: index * 6000, endMs: (index + 1) * 6000,
      })),
    }],
  };
  openLesson(project);
  const store = useLearningStore.getState();
  store.setMode('multiple-choice');
  store.setDifficulty('expert');
  store.recordAnswer('0', true);
  store.setCurrentTimeMs(7000);
  const view = render(<App />);
  const button = (name: string) => screen.getByText(name, { selector: 'button, button span' });
  fireEvent.click(button('clouds'));
  fireEvent.click(screen.getAllByRole('button', { name: /^\d(?!\s*gather$)/ })[0]);
  const before = captureProgress()!;
  expect(before.mistakes).toHaveLength(1);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'advanced' } });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'beginner' } });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button('Restart quiz'));
  fireEvent.click(button('Cancel'));
  const saved = captureProgress()!;
  expect(saved).toEqual({ ...before, difficulty: 'beginner', questionDifficulty: 'expert', updatedAt: expect.any(String) });
  await act(async () => {});
  view.unmount();
  openLesson(project, saved);
  render(<App />);
  expect(screen.getByText('Blank 2 of 2')).toBeVisible();
  fireEvent.click(button('gather'));
  act(() => store.setCurrentTimeMs(12500));
  expect(screen.getByText(/beginner \(1 blank\)/i)).toBeVisible();
  expect(captureProgress()).toMatchObject({ score: 18, completedCueIds: ['0', '1'], mistakes: before.mistakes });
  fireEvent.click(button('Restart quiz'));
  fireEvent.click(button('Confirm & Restart'));
  expect(captureProgress()).toMatchObject({
    currentTimeMs: 0, completedCueIds: [], score: 0, mistakes: [], partialAnswer: null, difficulty: 'beginner',
  });
  await act(async () => {});
});
