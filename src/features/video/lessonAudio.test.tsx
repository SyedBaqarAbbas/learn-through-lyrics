import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useLessonAudio } from './lessonAudio';
import { AudioPlayer } from './AudioPlayer';
import type { VideoPlayerAdapter } from '../../types/player';

const switchSource = vi.fn();
const cancel = vi.fn();
const revoke = vi.fn();
const ready = vi.fn<(player: VideoPlayerAdapter) => void>();
const state = vi.fn();
let probe: HTMLAudioElement;

function Lesson({ id = 'lesson', time = 1000 }) {
  const audio = useLessonAudio(id, switchSource, () => time, cancel);
  return <>
    {audio.picker}
    <button onClick={audio.toggle}>{audio.file ? 'Video' : 'Audio only'}</button>
    {audio.error && <p role="alert">{audio.error}</p>}
    {audio.file && <AudioPlayer file={audio.file} onReady={ready} onStateChange={state} onError={audio.fail}/>}
  </>;
}

function select(name = 'recording.wav', type = 'audio/wav') {
  const file = new File(['test'], name, { type });
  fireEvent.change(screen.getByLabelText('Choose local audio'), { target: { files: [file] } });
}

function metadata(node: HTMLAudioElement, duration: number) {
  Object.defineProperty(node, 'duration', { configurable: true, value: duration });
  fireEvent.loadedMetadata(node);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.stubGlobal('Audio', class {
    constructor() {
      probe = document.createElement('audio');
      return probe;
    }
  });
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:recording'), revokeObjectURL: revoke });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the active player when cancelled, unreadable, or too short for the current position', () => {
  render(<Lesson/>);
  fireEvent(screen.getByLabelText('Choose local audio'), new Event('cancel'));
  select('notes.txt', 'text/plain');
  expect(screen.getByRole('alert')).toHaveTextContent('playable audio');
  select();
  fireEvent.error(probe);
  select();
  metadata(probe, 0.5);
  expect(screen.getByRole('alert')).toHaveTextContent('ends before');
  expect(cancel).toHaveBeenCalledTimes(4);
  expect(switchSource).not.toHaveBeenCalled();
  expect(revoke).toHaveBeenCalledTimes(2);
});

it('keeps a valid file for the lesson, rejects a failed replacement and releases it on exit', () => {
  const view = render(<Lesson/>);
  select();
  expect(switchSource).not.toHaveBeenCalled();
  metadata(probe, 22);
  const media = view.container.querySelector('audio')!;
  metadata(media, 22);
  const adapter = ready.mock.calls[0][0];
  adapter.setPlaybackRate(0.75);
  adapter.seekTo(12);
  expect(media.playbackRate).toBe(0.75);
  expect(adapter.getCurrentTime()).toBe(12);
  select();
  fireEvent.error(probe);
  expect(view.container.querySelector('audio')).toBe(media);
  expect(switchSource).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Video'));
  expect(adapter.isReady()).toBe(false);
  expect(media.hasAttribute('src')).toBe(false);
  fireEvent.click(screen.getByText('Audio only'));
  expect(view.container.querySelector('audio')).toBeInTheDocument();
  view.rerender(<Lesson id="other"/>);
  expect(view.container.querySelector('audio')).toBeNull();
  expect(revoke).toHaveBeenCalledTimes(4);
});

it('ignores obsolete file events after leaving a lesson and handles playback failure', async () => {
  const view = render(<Lesson/>);
  select();
  view.rerender(<Lesson id="other"/>);
  metadata(probe, 20);
  expect(switchSource).not.toHaveBeenCalled();
  select();
  metadata(probe, 20);
  const el = view.container.querySelector('audio')!;
  metadata(el, 20);
  vi.spyOn(el, 'play').mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
  await act(async () => ready.mock.calls[0][0].play());
  expect(state).toHaveBeenCalledWith('paused');
  expect(view.container.querySelector('audio')).toBe(el);
  fireEvent.error(el);
  expect(view.container.querySelector('audio')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('playable audio');
});
