import { expect, test, type Page } from '@playwright/test';
import { briefings, projectTitle, song, track } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });

const search = '**/api/music/search?*';
const lyrics = '**/api/music/lyrics?*';

async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}

async function enterSearch(page: Page, title = song.title) {
  await page.goto('/tv.html');
  await expect(page.getByRole('button', { name: 'Open lesson' })).toBeFocused();
  await press(page, 'ArrowUp');
  await expect(page.getByRole('button', { name: 'Search music' })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type(title);
  await press(page, 'Enter');
}

test.beforeEach(async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.route(search, route => {
    expect(new URL(route.request().url()).searchParams.get('q')).toBe(song.title);
    return route.fulfill({ json: [song] });
  });
});

test('adds a song, reopens it after reload, and preserves a single lesson with progress', async ({ page }) => {
  let lookups = 0;
  await page.route(lyrics, route => {
    lookups++;
    expect(Object.fromEntries(new URL(route.request().url()).searchParams))
      .toEqual({ title: song.title, artist: song.artist, duration: String(song.duration) });
    return route.fulfill({ json: track });
  });
  await enterSearch(page);
  await expect(page.getByRole('button', { name: /Test Song.*Add to library/ })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('status')).toContainText('Added to My lessons');
  await expect(page.getByRole('button', { name: /Test Song.*Open lesson/ })).toBeFocused();
  await press(page, 'Escape');
  await expect(page.getByRole('button', { name: 'Search music' })).toBeFocused();
  const lesson = page.locator('.project').filter({ hasText: projectTitle });
  await expect(lesson).toBeVisible();
  await page.reload();
  await expect(lesson).toBeVisible();
  await press(page, 'ArrowDown', 'Enter');
  await expect(page.getByText('Line 1 of 2')).toBeVisible();
  await press(page, 'ArrowRight', 'ArrowRight', 'Enter');
  await expect(page.getByText('Line 2 of 2')).toBeVisible();
  await press(page, 'Escape');
  await enterSearch(page);
  await expect(page.getByRole('button', { name: /Test Song.*Open lesson/ })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByText('Line 2 of 2')).toBeVisible();
  await press(page, 'Escape');
  await expect(lesson).toHaveCount(1);
  expect(lookups).toBe(1);
});

test('supports videos, unmatched lyrics and retry without losing remote focus', async ({ page }) => {
  await page.route(lyrics, route => route.fulfill({ json: null }));
  await enterSearch(page);
  await expect(page.getByRole('button', { name: /Add to library/ })).toBeFocused();
  const videos = page.waitForRequest(req => req.url().includes('kind=videos'));
  await press(page, 'ArrowUp', 'Enter');
  await videos;
  const add = page.getByRole('button', { name: /Add to library/ });
  await expect(add).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('status')).toContainText('No synced lyrics');
  await page.route(lyrics, route => route.fulfill({ status: 502 }));
  await press(page, 'Enter');
  await expect(page.getByRole('status')).toContainText('try again');
  await expect(page.getByRole('button', { name: /Test Song.*Lookup failed · Retry/ })).toBeFocused();
  await page.route(lyrics, route => route.fulfill({ json: track }));
  await press(page, 'Enter');
  await expect(page.getByRole('status')).toContainText('Added to My lessons');
});

test('Back cancels pending lyrics and does not save an unwanted lesson', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(lyrics, async route => {
    await pending;
    await route.fulfill({ json: track });
  });
  await enterSearch(page);
  await expect(page.getByRole('button', { name: /Add to library/ })).toBeFocused();
  const lookup = page.waitForRequest(lyrics);
  await press(page, 'Enter');
  await lookup;
  const aborted = page.waitForEvent('requestfailed', req => req.url().includes('/api/music/lyrics'));
  await press(page, 'Escape');
  await expect(page.getByRole('button', { name: 'Search music' })).toBeFocused();
  release();
  await aborted;
  await page.reload();
  await expect(page.getByText(/to send a video/)).toBeVisible();
  await expect(page.locator('.project')).toHaveCount(0);
});

test('empty results and network errors allow a fresh query and remote scrolling', async ({ page }) => {
  await page.route(search, route => route.fulfill({ status: 502 }));
  await enterSearch(page);
  await expect(page.getByRole('status')).toContainText('Check your connection');
  await page.route(search, route => route.fulfill({ json: [] }));
  await press(page, 'ArrowRight', 'Enter');
  await expect(page.getByRole('status')).toContainText('No songs found');
  const items = Array.from({ length: 8 }, (_, i) =>
    ({ ...song, title: 'Test song ' + i, videoId: 'abcdefghij' + i }));
  await page.route(search, route => route.fulfill({ json: items }));
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: /Test song 0/ })).toBeFocused();
  await press(page, ...Array(7).fill('ArrowDown'));
  const last = page.getByRole('button', { name: /Test song 7/ });
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 0.99 });
});

test('D-pad revisits distinct checked recordings and a saved lesson in place', async ({ page }) => {
  await page.route(search, route => route.fulfill({ json: briefings }));
  let calls = 0;
  await page.route(lyrics, route => {
    calls++;
    if (calls === 2) return route.fulfill({ status: 502 });
    return route.fulfill({ json: calls === 1 ? null : track });
  });
  await enterSearch(page, briefings[0].title);
  const rows = page.getByRole('region', { name: 'Search results' }).getByRole('button');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toBeFocused();
  await press(page, 'Enter');
  await expect(rows.first()).toHaveAccessibleName(/Recording 0001.*No synced match · Retry/);
  await press(page, 'ArrowDown', 'Enter');
  await expect(rows.nth(1)).toHaveAccessibleName(/Recording 0002.*Lookup failed · Retry/);
  await press(page, 'ArrowDown', 'Enter');
  await expect(rows.last()).toHaveAccessibleName(/Evening edition.*Open lesson/);
  await expect(rows.last()).toBeFocused();
  await press(page, 'Escape');
  await expect(page.getByRole('button', { name: 'Search music' })).toBeFocused();
  await press(page, 'Enter');
  await page.getByRole('searchbox').fill(briefings[0].title);
  await press(page, 'Enter');
  await expect(rows.first()).toBeFocused();
  await expect(rows.first()).toContainText('No synced match');
  await expect(rows.last()).toContainText('Open lesson');
  await press(page, 'ArrowDown');
  await expect(rows.nth(1)).toBeFocused();
  await expect(rows.nth(1)).toContainText('Lookup failed');
  expect(calls).toBe(3);
  await press(page, 'Enter');
  await expect(rows.nth(1)).toContainText('Open lesson');
  await expect(rows.nth(1)).toBeFocused();
  expect(calls).toBe(4);
});
