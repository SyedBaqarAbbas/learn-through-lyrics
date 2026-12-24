import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { parseCsv } from '../features/transcripts/subtitleParser';
import { useLearningStore } from '../stores/useLearningStore';
import { usePlayback } from './usePlayback';

const [cue] = parseCsv('Start,Duration,Text\n4,6,blue');
function adapter(time: number) {
  return {
    play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), isReady: () => true,
    getDuration: () => 30, getCurrentTime: () => time, setPlaybackRate: vi.fn(),
  };
}

afterEach(() => {
  vi.useRealTimers();
  useLearningStore.getState().setProject(null);
});

it('keeps an open practice clip and its speed through the Android picker pause', () => {
  const { result, unmount } = renderHook(() => usePlayback(cue, true, false, false, 0.75));
  const video = adapter(5.432);
  const audio = adapter(6.5);
  act(() => result.current.ready(video));
  act(() => result.current.state('playing'));
  const resume = result.current.pause();
  act(() => result.current.state('paused'));
  act(() => result.current.switchSource(resume));
  expect(video.pause).toHaveBeenCalled();
  expect(result.current.started).toBe(true);
  expect(result.current.finished).toBe(false);
  act(() => result.current.ready(audio));
  expect(audio.seekTo).toHaveBeenCalledWith(5.432);
  expect(audio.setPlaybackRate).toHaveBeenCalledWith(0.75);
  expect(audio.play).toHaveBeenCalledOnce();

  act(() => result.current.state('playing'));
  act(() => result.current.switchSource());
  expect(audio.pause).toHaveBeenCalledOnce();
  act(() => result.current.pause()); // Media pause while the replacement loads.
  const nextVideo = adapter(0);
  act(() => result.current.ready(nextVideo));
  expect(nextVideo.seekTo).toHaveBeenCalledWith(6.5);
  expect(nextVideo.play).not.toHaveBeenCalled();
  act(() => result.current.start(cue));
  expect(nextVideo.seekTo).toHaveBeenLastCalledWith(4);
  expect(nextVideo.play).toHaveBeenCalledOnce();
  unmount();
});

it('keeps answers available at an automatic stop and replays the same line on Play', () => {
  vi.useFakeTimers();
  const { result, unmount } = renderHook(() => usePlayback(cue, true, false, false));
  const video = adapter(10);
  act(() => result.current.ready(video));
  act(() => result.current.state('playing'));
  act(() => vi.advanceTimersByTime(45));
  act(() => result.current.state('paused'));
  act(() => result.current.switchSource());
  const audio = adapter(10);
  act(() => result.current.ready(audio));
  expect(audio.seekTo).toHaveBeenCalledWith(10);
  expect(audio.play).not.toHaveBeenCalled();
  expect(result.current.started).toBe(true);
  expect(result.current.finished).toBe(true);
  act(() => result.current.toggle(cue));
  expect(audio.seekTo).toHaveBeenLastCalledWith(4);
  expect(audio.play).toHaveBeenCalledOnce();
  unmount();
});
