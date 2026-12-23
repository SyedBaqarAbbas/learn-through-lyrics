import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { song, track } from '../e2e/musicFixture';
import * as db from './features/persistence/db';
import { useLearningStore } from './stores/useLearningStore';
import type { VideoProject } from './types/transcript';

vi.mock('./features/video/YouTubePlayer', () => ({ YouTubePlayer: () => null }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useLearningStore.setState(useLearningStore.getInitialState());
});

it('resumes a partial typing quiz from search and keeps attempts and languages separate', async () => {
  const projects: VideoProject[] = [];
  const progress = new Map<string, db.SavedProjectProgress>();
  vi.spyOn(db, 'getAllProjects').mockImplementation(async () => [...projects]);
  vi.spyOn(db, 'saveProject').mockImplementation(async project => { projects.unshift(project); });
  vi.spyOn(db, 'saveProgress').mockImplementation(async saved => { progress.set(saved.projectId, saved); });
  vi.spyOn(db, 'getProgress').mockImplementation(async id => progress.get(id));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 10, 10));
  let lyrics = track;
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.includes('/search?') ? [song] : lyrics));

  render(<App />);
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: song.title } });
  fireEvent.submit(input.closest('form')!);
  const select = async () => fireEvent.click(await screen.findByText(song.title));
  const home = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await screen.findByRole('searchbox');
  };
  await select();
  fireEvent.click(await screen.findByRole('button', { name: 'typing' }));
  act(() => useLearningStore.setState({
    difficulty: 'expert', completedCueIds: new Set(['a']), currentTimeMs: 6500,
    partialAnswer: { cueId: 'b', activeBlankIndex: 1, disabledOptions: [] },
    score: 10, totalAttempts: 1, correctAnswers: 1,
  }));
  expect(screen.getByText('Blank 2 of 3')).toBeVisible();
  await home();
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1);
  await select();
  await screen.findByRole('button', { name: 'typing' });
  expect(screen.getByText('Question 2 of 2')).toBeVisible();
  expect(screen.getByText('Blank 2 of 3')).toBeVisible();
  expect(useLearningStore.getState().score).toBe(10);
  await home();
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: 'New attempt' }));
  fireEvent.click(await screen.findByRole('button', { name: 'typing' }));
  expect(screen.getByText('Question 1 of 2')).toBeVisible();
  await home();
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2);
  expect(screen.getByText('Attempt 2')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Open Test Song.*Attempt 1/ }));
  expect(await screen.findByText('Blank 2 of 3')).toBeVisible();
  await home();

  lyrics = { ...track, id: 'lrclib-48', languageCode: 'fr', languageName: 'French' };
  await select();
  expect(await screen.findByText('French')).toBeVisible();
  await home();
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3);
  expect(screen.getByText('French')).toBeVisible();
}, 15000);
