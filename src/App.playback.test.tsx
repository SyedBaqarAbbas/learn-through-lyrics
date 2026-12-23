import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import type { SavedProjectProgress } from './features/persistence/db';
import type { YTPlayerOptions } from './types/youtube';
import { useLearningStore } from './stores/useLearningStore';

vi.mock('./features/persistence/db', async (importOriginal) => {
  let saved: SavedProjectProgress | undefined;
  return {
    ...await importOriginal<typeof import('./features/persistence/db')>(),
    getAllProjects: async () => [{
      id: 'weather', title: 'Weather', youtubeVideoId: 'abcdefghijk', updatedAt: '2026-01-01',
      tracks: [{ id: 'en', filename: 'weather.csv', cues: [
        { id: 'rain', index: 0, startMs: 1000, endMs: 7000, text: 'rain falls', normalizedText: 'rain falls' },
      ] }],
    }],
    getProgress: async () => saved,
    saveProgress: async (progress: SavedProjectProgress) => { saved = progress; },
  };
});

const scrollIntoView = HTMLElement.prototype.scrollIntoView;
afterEach(() => {
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  vi.unstubAllGlobals();
  useLearningStore.setState(useLearningStore.getInitialState());
});

it('keeps a single speed selection in sync across modes and a fresh player', async () => {
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLElement.prototype.scrollIntoView = vi.fn();
  let rate = 1;
  let changeRate: (speed: number) => void;
  vi.stubGlobal('YT', {
    Player: class {
      constructor(_id: string, { events }: YTPlayerOptions) {
        rate = 1;
        changeRate = (speed) => {
          rate = speed;
          events?.onPlaybackRateChange?.({ target: this, data: speed });
        };
        queueMicrotask(() => events?.onReady?.({ target: this }));
      }
      setPlaybackRate(speed: number) { changeRate(speed); }
      getPlaybackRate() { return rate; }
      getAvailablePlaybackRates() { return [0.5, 0.75, 1, 1.25, 1.5]; }
      playVideo = vi.fn();
      pauseVideo = vi.fn();
      stopVideo = vi.fn();
      seekTo = vi.fn();
      getCurrentTime() { return 0; }
      getDuration() { return 7; }
      getPlayerState() { return 2; }
      destroy = vi.fn();
    },
  });
  const open = async () => {
    const app = render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Open Weather/ }));
    await screen.findByRole('group', { name: 'Playback speed' });
    return app;
  };
  const click = (name: string) => fireEvent.click(screen.getByText(name, { selector: 'button' }));
  const check = (speed: number) => {
    expect(screen.getAllByText('Speed:')).toHaveLength(1);
    const group = screen.getByRole('group', { name: 'Playback speed' });
    expect(within(group).getByRole('button', { pressed: true })).toHaveTextContent(speed + 'x');
    expect(rate).toBe(speed);
  };

  const app = await open();
  click('1.5x');
  check(1.5);
  click('multiple choice');
  check(1.5);
  act(() => useLearningStore.getState().setCurrentTimeMs(1500));
  expect(screen.getByTitle('Listen to this line again')).toBeEnabled();
  check(1.5);
  click('0.5x');
  check(0.5);
  click('karaoke');
  check(0.5);
  click('typing');
  check(0.5);
  click('1.5x');
  check(1.5);
  app.unmount();
  useLearningStore.setState(useLearningStore.getInitialState());
  const resumed = await open();
  check(1.5);
  act(() => changeRate(0.75));
  check(0.75);
  resumed.unmount();
}, 15000);
