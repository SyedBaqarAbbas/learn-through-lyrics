import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { saveProgress } from '../features/persistence/db';
import { parseCsv } from '../features/transcripts/subtitleParser';
import { useLearningStore } from '../stores/useLearningStore';
import { Lesson } from './Lesson';
import { usePlayback } from './usePlayback';
import type { TvProgress } from './round';

vi.mock('../features/persistence/db', () => ({ saveProgress: vi.fn() }));
vi.mock('./train.mp3?inline', () => ({ default: 'data:audio/wav;base64,' }));

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function open(id: string, saved?: TvProgress) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const store = useLearningStore.getState();
  store.setProject({
    id, title: id, youtubeVideoId: '', youtubeUrl: '', createdAt: '', updatedAt: '',
    tracks: [{ id, languageName: 'English', languageCode: 'en', filename: 'test.csv', format: 'csv',
      cues: parseCsv('Start,Duration,Text\n0,6,red\n6,6,blue') }],
  });
  store.setMode('multiple-choice');
  store.setPlayerState('loading');
  const view = render(<Lesson exit={vi.fn()} saved={saved}/>);
  const audio = view.container.querySelector('audio')!;
  fireEvent.play(audio);
  return { ...view, audio };
}

const latest = () => structuredClone(vi.mocked(saveProgress).mock.calls.at(-1)![0]) as TvProgress;
const button = (name: string) => screen.getByRole('button', { name });

it('keeps each lesson speed with its quiz attempt when reopened', () => {
  const first = open('first');
  fireEvent.click(button('1×'));
  fireEvent.click(button('1.25×'));
  fireEvent.click(button('blue'));
  const fast = latest();
  expect(fast).toMatchObject({ playbackSpeed: 1.5, totalAttempts: 1 });
  first.unmount();

  const second = open('second');
  expect(second.audio.playbackRate).toBe(1);
  fireEvent.click(button('Slower'));
  const slow = latest();
  expect(slow.playbackSpeed).toBe(0.75);
  second.unmount();

  for (const saved of [fast, slow]) {
    const resumed = open(saved.projectId, saved);
    expect(button(saved.playbackSpeed + '×')).toBeVisible();
    expect(resumed.audio.playbackRate).toBe(saved.playbackSpeed);
    expect(latest()).toMatchObject({ rounds: saved.rounds, score: saved.score, activeCueIndex: saved.activeCueIndex });
    if (saved === slow) {
      fireEvent.click(button('0.75×'));
      expect(resumed.audio.playbackRate).toBe(1);
    }
    resumed.unmount();
  }
});

it.each([undefined, 9, 1.5])('falls back to normal for missing or unavailable speed %s', saved => {
  const [cue] = parseCsv('Start,Duration,Text\n0,6,orange');
  const adapter = {
    play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), isReady: () => true,
    getDuration: () => 6, getCurrentTime: () => 0,
    getAvailablePlaybackRates: () => [0.75, 1, 1.25], setPlaybackRate: vi.fn(),
  };
  const { result } = renderHook(() => usePlayback(cue, false, false, false, saved));
  act(() => result.current.ready(adapter));
  expect(result.current.speed).toBe(1);
  expect(adapter.setPlaybackRate).toHaveBeenCalledWith(1);
  act(() => result.current.changeSpeed(-1));
  expect(result.current.canSlow).toBe(false);
  expect(adapter.setPlaybackRate).toHaveBeenLastCalledWith(0.75);
});
