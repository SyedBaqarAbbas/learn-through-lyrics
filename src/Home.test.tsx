import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { mergeShortCues } from './features/exercises/mergeShortCues';
import { App } from './App';
import { TvApp } from './tv/main';
import { starter } from './tv/starter';
import { getAllProjects, getProgress, saveProgress } from './features/persistence/db';
import { useLearningStore } from './stores/useLearningStore';

vi.mock('react-dom/client', async importOriginal => ({
  ...await importOriginal<typeof import('react-dom/client')>(),
  createRoot: vi.fn(() => ({ render: vi.fn() })),
}));
vi.mock('./features/video/YouTubePlayer', () => ({ YouTubePlayer: () => null }));
vi.mock('./tv/Lesson', () => ({ Lesson: () => null }));
vi.mock('./features/persistence/db', { spy: true });

function library() {
  useLearningStore.getState().setProject(null);
  vi.mocked(saveProgress).mockResolvedValue(undefined);
  const projects = ['done', 'older', 'recent'].map(id => ({
    ...starter, id, title: 'YouTube Video (abcdefghijk)', youtubeVideoId: 'abcdefghijk',
    tracks: [{ ...starter.tracks[0], filename: id + '.csv' }],
  }));
  const questions = mergeShortCues(starter.tracks[0].cues);
  vi.mocked(getAllProjects).mockResolvedValue(projects);
  vi.mocked(getProgress).mockImplementation(async id => id === starter.id ? undefined : ({
    projectId: id, mode: 'typing', difficulty: 'expert', currentTimeMs: 0, activeCueIndex: -1,
    score: 0, totalAttempts: 1, correctAnswers: 0,
    mistakes: [{ targetWord: 'train', cueText: 'train', incorrectOptions: ['rain'] }],
    completedCueIds: id === 'done' ? questions.map(c => c.id) : [questions[0].id],
    partialAnswer: { cueId: questions[1].id, activeBlankIndex: 1, disabledOptions: [] },
    updatedAt: '2026-01-0' + (id === 'done' ? 3 : id === 'recent' ? 2 : 1),
  }));
}

test('empty Home keeps web search and the focused TV starter', async () => {
  window.scrollTo = vi.fn();
  vi.mocked(getAllProjects).mockResolvedValue([]);
  vi.mocked(getProgress).mockResolvedValue(undefined);
  const web = render(<App/>);
  expect(screen.getByRole('searchbox')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Continue/ })).toBeNull();
  web.unmount();
  render(<TvApp/>);
  expect(screen.getByRole('button', { name: 'Open lesson' })).toHaveFocus();
  expect(screen.getByText('The Last Train')).toBeVisible();
});

test('Home prioritizes the last unfinished attempt across tracks of one video', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
  library();
  render(<App/>);
  const resume = await screen.findByRole('button', { name: /^Continue/ });
  expect(resume).toHaveTextContent('recent.csv');
  expect(resume).toHaveTextContent('English');
  expect(resume).toHaveTextContent('Typing · Question 2 of 3 · Blank 2');
  expect(resume).toHaveTextContent('1 to review');
  expect(screen.getByRole('searchbox')).toBeVisible();
  fireEvent.click(resume);
  expect(await screen.findByText(/^Blank 2 of /)).toBeVisible();
  expect(useLearningStore.getState().project?.id).toBe('recent');
});

test('TV focuses Continue and resumes the right track via the remote', async () => {
  library();
  render(<TvApp/>);
  const resume = await screen.findByRole('button', { name: 'Continue' });
  expect(resume).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'recent.csv' })).toBeVisible();
  expect(screen.getAllByText(/Type · Question 2 of 3/).length).toBeGreaterThan(0);
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(screen.getByRole('button', { name: 'Search music' })).toHaveFocus();
  fireEvent.keyDown(window, { key: 'ArrowDown' });
  expect(resume).toHaveFocus();
  fireEvent.click(resume);
  await vi.waitFor(() => expect(useLearningStore.getState().project?.id).toBe('recent'));
});
