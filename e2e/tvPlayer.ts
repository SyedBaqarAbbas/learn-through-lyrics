import { expect, type Page } from '@playwright/test';
import type { YTPlayer, YTPlayerOptions } from '../src/types/youtube';

declare global {
  interface Window {
    tvPlayer: YTPlayer & {
      time: number;
      seekDelay: number;
      duration: number;
      rate: number;
      calls: (string | number)[];
      ready(): void;
      signal(state: number): void;
      fail(code: number): void;
    };
  }
}

export function activeScore(page: Page, points: number) {
  return page.locator('.controls').getByText(new RegExp(`^(?:Assisted · )?${points} pts$`));
}

// Opt in only for tests that exercise silent practice or local audio.
export async function enableNoVideo(page: Page) {
  await page.route('**/src/config/features.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const noVideoEnabled = true;',
  }));
}

// Run the real iframe adapter without network access. Tests control playback
// time explicitly so the cue boundary never races the remote key presses.
export async function mockTvPlayer(page: Page, autoReady = true) {
  await page.addInitScript(autoReady => {
    const PlayerState = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
    class Player implements YTPlayer {
      time = 0;
      seekDelay = 0;
      duration = 180;
      rate = 1;
      state = PlayerState.UNSTARTED;
      calls: (string | number)[] = [];
      events: YTPlayerOptions['events'];
      constructor(_element: unknown, options: YTPlayerOptions) {
        this.events = options.events;
        window.tvPlayer = this;
        if (autoReady) queueMicrotask(() => this.ready());
      }
      ready() { this.events?.onReady?.({ target: this }); }
      signal(data: number) {
        this.state = data;
        this.events?.onStateChange?.({ target: this, data });
      }
      fail(data: number) { this.events?.onError?.({ target: this, data }); }
      playVideo() { this.calls.push('play'); this.signal(PlayerState.PLAYING); }
      pauseVideo() { this.calls.push('pause'); this.signal(PlayerState.PAUSED); }
      stopVideo() { this.signal(PlayerState.ENDED); }
      seekTo(seconds: number) {
        this.calls.push(seconds);
        if (this.seekDelay) setTimeout(() => { this.time = seconds; }, this.seekDelay);
        else this.time = seconds;
      }
      getCurrentTime() { return this.time; }
      getDuration() { return this.duration; }
      setPlaybackRate(rate: number) { this.rate = rate; }
      getPlaybackRate() { return this.rate; }
      getAvailablePlaybackRates() { return [0.5, 0.75, 1, 1.25, 1.5]; }
      getPlayerState() { return this.state; }
      destroy() { this.calls.push('destroy'); }
    }
    window.YT = { PlayerState, Player };
  }, autoReady);
}

export async function finishClip(page: Page) {
  await page.evaluate(() => { window.tvPlayer.time += 60; });
}

export async function openTvLesson(page: Page, text = 'Start,Duration,Text\n0,6,rain\n6,6,clouds') {
  await page.goto('/tv.html');
  // A previous import in the same test can leave an unfinished quiz on Home.
  await expect(page.getByRole('button', { name: /^(Open lesson|Continue)$/ })).toBeFocused();
  await page.evaluate(text => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      if (data !== 'start') return;
      const upload = JSON.stringify({ url: 'abcdefghijk', filename: 'Example.csv', title: 'My video', text });
      port1.postMessage(JSON.stringify({ upload }));
    };
    window.dispatchEvent(new MessageEvent('message', { data: 'ltl', ports: [port2] }));
  }, text);
  await page.getByRole('button', { name: 'Add lesson' }).click();
  await page.getByRole('button', { name: 'Save and open' }).click();
  await expect(page.getByRole('button', { name: 'Quiz', exact: true })).toBeVisible();
}

// Freeze between polls to check command order at the instant of the click.
export async function delaySeek(page: Page) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.evaluate(() => {
    window.tvPlayer.calls.length = 0;
    window.tvPlayer.seekDelay = 300;
  });
}
