import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { saveProject } from './features/persistence/db';
import { useLearningStore } from './stores/useLearningStore';
import type { YTPlayerOptions } from './types/youtube';

vi.mock('./features/persistence/db', async importOriginal => ({
  ...(await importOriginal<typeof import('./features/persistence/db')>()),
  getAllProjects: async () => [],
  saveProject: vi.fn(async () => {}),
  saveProgress: async () => {},
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  useLearningStore.getState().setProject(null);
});

it.each(['before', 'after'])('recovers from disabled embedding %s SRT import', async stage => {
  const players: Player[] = [];
  class Player {
    playVideo = vi.fn();
    destroy = vi.fn();
    readonly options: YTPlayerOptions;
    constructor(_element: string, options: YTPlayerOptions) {
      this.options = options;
      players.push(this);
      queueMicrotask(() => options.events?.onReady?.({ target: this }));
    }
    pauseVideo = vi.fn();
    stopVideo = vi.fn();
    seekTo = vi.fn();
    getCurrentTime = () => 0;
    getDuration = () => 180;
    setPlaybackRate = vi.fn();
    getPlaybackRate = () => 1;
    getAvailablePlaybackRates = () => [1];
    getPlayerState = () => 2;
  }
  vi.stubGlobal('YT', { Player });
  vi.stubGlobal('scrollTo', vi.fn());
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 120, 300, 200));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Paste link' }));
  const choose = (id: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'https://youtu.be/' + id } });
    fireEvent.click(screen.getByRole('button', { name: /Upload subtitles|Use this recording/ }));
  };
  choose('abcdefghijk');
  const upload = async () => {
    const file = new File(['1\n00:00:03,000 --> 00:00:09,000\nrain falls'], 'weather.srt');
    fireEvent.change(screen.getByLabelText(/Choose a CSV/), { target: { files: [file] } });
    await screen.findByText('Synchronized Subtitles');
  };
  if (stage === 'after') {
    await upload();
    fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  }
  await waitFor(() => expect(players.length).toBeGreaterThan(0));
  const target = players.at(-1)!;
  act(() => target.options.events?.onError?.({ target, data: stage === 'before' ? 101 : 150 }));
  expect(screen.getByText(/disabled embedding/)).toBeVisible();
  expect(screen.queryByLabelText(/Choose a CSV/)).toBeNull();
  expect(screen.queryByText(/Waiting for a subtitle/)).toBeNull();
  expect(screen.queryAllByRole('button', { name: /replay/i })).toHaveLength(0);
  fireEvent.keyDown(window, { key: 'r' });
  expect(target.playVideo).not.toHaveBeenCalled();
  choose('abcdefghijk');
  expect(screen.getByText(/same video/)).toBeVisible();
  choose('lmnopqrstuv');
  if (stage === 'before') await upload();
  await screen.findByText('Synchronized Subtitles');
  expect(vi.mocked(saveProject).mock.calls.at(-1)?.[0]).toMatchObject({
    youtubeVideoId: 'lmnopqrstuv',
    tracks: [{ filename: 'weather.srt', cues: [{ text: 'rain falls', startMs: 3000, endMs: 9000 }] }],
  });
  expect(players.at(-1)?.options.videoId).toBe('lmnopqrstuv');
  fireEvent.keyDown(window, { code: 'Space' });
  expect(players.at(-1)?.playVideo).toHaveBeenCalled();
});

it('keeps rejected backups beside Restore Backup with a keyboard retry', async () => {
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  render(<App />);
  const input = screen.getByLabelText('Restore Backup (.json)');
  const openPicker = vi.spyOn(input, 'click');
  for (const [text, reason] of [
    ['{', 'invalid JSON'],
    ['{}', 'could not recognize'],
    ['{}', 'could not recognize'],
    ['{"version":2}', 'backup version'],
  ]) {
    input.focus();
    await act(async () => {
      fireEvent.change(input, { target: { files: [{ text: async () => text }] } });
    });
    expect(alert).not.toHaveBeenCalled();
    const warning = screen.getByRole('alert');
    expect(warning).toHaveTextContent(reason);
    expect(warning).toHaveTextContent('Your saved progress is unchanged');
    const retry = screen.getByRole('button', { name: 'Choose another backup file' });
    expect(retry).toHaveFocus();
    openPicker.mockClear();
    fireEvent.click(retry);
    expect(openPicker).toHaveBeenCalledOnce();
    expect(warning).toBeVisible();
    expect(saveProject).not.toHaveBeenCalled();
  }
});

it('keeps backup errors out of subtitle validation and retries the subtitle picker', async () => {
  vi.stubGlobal('YT', { Player: class { destroy() {} } });
  vi.stubGlobal('scrollTo', vi.fn());
  render(<App />);
  const backup = screen.getByLabelText('Restore Backup (.json)');
  const openBackup = vi.spyOn(backup, 'click');
  const rejectBackup = async () => {
    fireEvent.change(backup, { target: { files: [new File(['{'], 'broken.json')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid JSON');
  };
  await rejectBackup();
  fireEvent.click(screen.getByRole('button', { name: 'Paste link' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'https://youtu.be/abcdefghijk' } });
  fireEvent.click(screen.getByRole('button', { name: /Upload subtitles/ }));
  const subtitles = screen.getByLabelText(/Choose a CSV/);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: /Choose another/ })).toBeNull();
  expect(backup).not.toHaveAttribute('aria-describedby');

  const openSubtitles = vi.spyOn(subtitles, 'click');
  const upload = (csv: string) => fireEvent.change(subtitles, {
    target: { files: [new File([csv], 'workshop.csv')] },
  });
  upload('Start,Duration,Text\nbad,2,Check the gauge');
  expect(await screen.findByRole('alert')).toHaveTextContent('Correct the times');
  fireEvent.click(screen.getByRole('button', { name: 'Choose another subtitle file' }));
  expect(openSubtitles).toHaveBeenCalledOnce();
  expect(openBackup).not.toHaveBeenCalled();
  upload('Start,Duration,Text\n1,2,Check the gauge');
  await screen.findByText('Synchronized Subtitles');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(saveProject).toHaveBeenCalledWith(expect.objectContaining({
    tracks: [expect.objectContaining({ filename: 'workshop.csv' })],
  }));

  await rejectBackup();
  fireEvent.click(screen.getByRole('button', { name: 'Choose another backup file' }));
  expect(openBackup).toHaveBeenCalledOnce();
});
