import { test, expect } from '@playwright/test';

const song = {
  videoId: 'abcdefghijk', title: 'Test Song', byline: 'Example & Guest', artist: 'Example', duration: 135,
};
const projectTitle = 'Test Song — Example & Guest';
const track = {
  id: 'lrclib-47', filename: 'lrclib-47.lrc', format: 'lrc',
  languageName: 'Synced lyrics · LRCLIB', languageCode: 'und',
  cues: [
    { id: 'a', index: 0, text: 'The first line', normalizedText: 'the first line', startMs: 0, endMs: 6000 },
    { id: 'b', index: 1, text: 'The second line', normalizedText: 'the second line', startMs: 6000, endMs: 11000 },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', route => route.abort());
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.route('https://img.youtube.com/**', route => route.abort());
  await page.route('**/api/music/search?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('q')).toBe('Test Song');
    return route.fulfill({ json: [song] });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /search music/i }).click();
  await page.getByRole('searchbox').fill('Test Song');
  await page.getByRole('searchbox').press('Enter');
});

test('selecting a song creates a saved project with exercises without a subtitle file', async ({ page }) => {
  await page.route('**/api/music/lyrics?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({ artist: 'Example', title: 'Test Song', duration: '135' });
    return route.fulfill({ json: track });
  });
  await page.getByRole('button', { name: /Test Song/ }).press('Space');
  await expect(page.getByRole('heading', { name: projectTitle })).toBeVisible();
  await expect(page.getByText('The second line')).toBeVisible();
  await page.getByRole('button', { name: 'multiple choice' }).click();
  await expect(page.getByRole('button', { name: /^1 / })).toBeVisible();
  await page.reload();
  await page.getByRole('heading', { name: projectTitle }).click();
  await expect(page.getByText(track.languageName)).toBeVisible();
  await page.getByRole('button', { name: 'Import Subtitles' }).click();
  await expect(page.getByText(`https://www.youtube.com/watch?v=${song.videoId}`)).toBeVisible();
});

test('a video with no matching lyrics can be imported manually without retyping its URL', async ({ page }) => {
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: null }));
  const videoSearch = page.waitForRequest(request => request.url().includes('kind=videos'));
  await page.getByRole('button', { name: 'Videos' }).click();
  await videoSearch;
  await page.getByRole('button', { name: /Test Song/ }).click();
  await expect(page.getByRole('alert')).toContainText('No synced lyrics');
  await expect(page.getByText('Recent Saved Projects')).toHaveCount(0);
  await page.getByRole('button', { name: 'Import subtitles for this video' }).click();
  await expect(page.getByText(`https://www.youtube.com/watch?v=${song.videoId}`)).toBeVisible();
  await page.locator('input[accept*=".srt"]').setInputFiles({
    name: 'example.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,4,Manual line'),
  });
  await expect(page.getByRole('heading', { name: projectTitle })).toBeVisible();
  await expect(page.getByText('English')).toBeVisible();
});

test('a late lyrics response cannot replace a manual import', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/music/lyrics?*', async route => {
    await pending;
    await route.fulfill({ json: track });
  });
  const lookup = page.waitForRequest('**/api/music/lyrics?*');
  await page.getByRole('button', { name: /Test Song/ }).click();
  await lookup;
  await expect(page.getByText('Finding synced lyrics…')).toBeVisible();
  const aborted = page.waitForEvent('requestfailed', req => req.url().includes('/api/music/lyrics'));
  await page.getByRole('button', { name: 'Paste link' }).click();
  release();
  await aborted;
  await expect(page.getByRole('button', { name: 'Start Learning' })).toBeVisible();
  await expect(page.getByText('Recent Saved Projects')).toHaveCount(0);
});

test('an unavailable lyrics service leaves search results available for retry', async ({ page }) => {
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ status: 502 }));
  const result = page.getByRole('button', { name: /Test Song/ });
  await result.click();
  await expect(page.getByRole('alert')).toContainText('retry');
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: track }));
  await result.click();
  await expect(page.getByRole('heading', { name: projectTitle })).toBeVisible();
});

test('selecting a result on a phone opens at the top of a workspace that fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 });
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: track }));
  await page.getByRole('button', { name: /Test Song/ }).click();
  await expect(page.getByRole('heading', { name: projectTitle })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});
