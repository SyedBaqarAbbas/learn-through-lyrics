import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { briefing, song, track } from '../e2e/musicFixture';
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
  let lookups = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/search?')) return Response.json([song]);
    lookups++;
    return Response.json(lyrics);
  });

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
  expect(lookups).toBe(1);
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
  fireEvent.click(screen.getByRole('button', { name: 'Check fresh lyrics' }));
  expect(await screen.findByText('French')).toBeVisible();
  await home();
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3);
  expect(screen.getByText('French')).toBeVisible();
  expect(screen.getAllByText(/^Attempt /)).toHaveLength(2);
  expect(screen.queryByText('Attempt 3')).toBeNull();
  await select();
  expect(screen.getByRole('button', { name: /Resume saved .*French/ })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Resume saved .*Attempt 1/ }));
  expect(await screen.findByText('Blank 2 of 3')).toBeVisible();
  expect(lookups).toBe(2);
}, 15000);

it('lets the same search result retry when saved progress fails to load', async () => {
  const saved: VideoProject = {
    id: 'saved', title: 'Saved lesson', youtubeVideoId: song.videoId,
    youtubeUrl: `https://youtu.be/${song.videoId}`, tracks: [{ ...track, format: 'lrc' }],
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  };
  vi.spyOn(db, 'getAllProjects').mockResolvedValue([saved]);
  const getProgress = vi.spyOn(db, 'getProgress').mockResolvedValue(undefined);
  vi.spyOn(db, 'saveProgress').mockResolvedValue(undefined);
  vi.stubGlobal('alert', vi.fn());
  vi.stubGlobal('scrollTo', vi.fn());
  let checks = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/search?')) return Response.json([song]);
    return ++checks === 1 ? Response.json(null) : new Response(null, { status: 502 });
  });

  render(<App />);
  const recent = await screen.findByRole('button', { name: /^Open Saved lesson/ });
  getProgress.mockRejectedValueOnce(new Error('Read failed'));
  await act(async () => { fireEvent.click(recent); });
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('Could not load saved progress'));
  vi.mocked(alert).mockClear();

  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: song.title } });
  fireEvent.submit(input.closest('form')!);
  const result = await screen.findByRole('button', { name: /^Test Song/ });
  const fresh = screen.getByRole('button', { name: 'Check fresh lyrics' });
  fireEvent.click(fresh);
  await screen.findByText(/No synced lyrics matched/);
  fireEvent.click(fresh);
  await screen.findByText(/Couldn’t reach/);
  getProgress.mockRejectedValueOnce(new Error('Read failed'));
  fireEvent.click(result);
  expect(await screen.findByRole('alert')).toHaveTextContent(/retry/);
  expect(alert).not.toHaveBeenCalled();
  expect(result).toBeEnabled();
  fireEvent.click(result);
  expect(await screen.findByRole('heading', { name: saved.title, level: 2 })).toBeVisible();
  expect(useLearningStore.getState().project?.id).toBe(saved.id);
  expect(checks).toBe(2);
});

it('flags a saved recording beyond the first page and retains failed checks across searches', async () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ ...briefing, videoId: 'report0000' + i }));
  vi.spyOn(db, 'getAllProjects').mockResolvedValue([{
    id: 'forecast', title: 'Saved briefing', youtubeVideoId: rows[8].videoId,
    youtubeUrl: 'https://youtu.be/' + rows[8].videoId, tracks: [{ ...track, format: 'lrc' }],
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  }]);
  let calls = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/search?')) return Response.json(rows);
    return ++calls === 1 ? Response.json(null) : new Response(null, { status: 502 });
  });
  render(<App />);
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: briefing.title } });
  fireEvent.submit(input.closest('form')!);
  const first = await screen.findByRole('button', { name: /Recording 0000/ });
  first.focus();
  fireEvent.click(first);
  await screen.findByText('No synced match · Retry');
  expect(first).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: /Recording 0001/ }));
  await screen.findByText('Lookup failed · Retry');
  fireEvent.submit(input.closest('form')!);
  fireEvent.click(await screen.findByRole('button', { name: /Show 1 more recording · 1 saved or matched/ }));
  expect(screen.getByRole('button', { name: /Recording 0008.*In library/ })).toHaveFocus();
  expect(screen.getByRole('button', { name: /Recording 0000/ })).toHaveTextContent('No synced match');
  expect(screen.getByRole('button', { name: /Recording 0001/ })).toHaveTextContent('Lookup failed');
  expect(calls).toBe(2);
});
