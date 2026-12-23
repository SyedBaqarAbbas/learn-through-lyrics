import { expect, test } from '@playwright/test';
import { song, track } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

test.beforeEach(async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.route('https://img.youtube.com/**', route => route.abort());
  await page.goto('/');
});

test('starts with song search and routes pasted video links directly to subtitle import', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Search music' })).toHaveAttribute('aria-pressed', 'true');
  const search = page.getByRole('searchbox');
  const queries: string[] = [];
  await page.route('**/api/music/search?*', route => {
    queries.push(new URL(route.request().url()).searchParams.get('q') ?? '');
    return route.fulfill({ json: [song] });
  });
  // Both raw YouTube IDs and some song names are eleven characters long.
  await search.fill('Abracadabra');
  await search.press('Enter');
  await expect(page.getByRole('button', { name: /Test Song/ })).toBeVisible();
  await search.fill('https://youtu.be/not-valid');
  await search.press('Enter');
  await expect(page.getByRole('status')).toContainText('public YouTube video link');
  const link = 'https://youtu.be/' + song.videoId;
  await search.fill(link);
  await expect(page.getByRole('status')).toContainText('CSV, SRT or VTT');
  await page.getByRole('button', { name: 'Upload subtitles' }).click();
  await expect(page.getByText('https://www.youtube.com/watch?v=' + song.videoId)).toBeVisible();
  await expect(page.getByLabel('Choose a CSV, SRT or VTT subtitle file')).toHaveAttribute('accept', '.csv,.srt,.vtt');
  await page.goBack();
  await expect(search).toHaveValue(link);
  await page.getByRole('button', { name: 'Search by title instead' }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await page.getByRole('button', { name: 'Paste link' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(link);
  expect(queries).toEqual(['Abracadabra']);
});

test('keyboard users can return Home and open saved lessons independently of export and delete', async ({ page }) => {
  await page.getByRole('button', { name: 'Paste link' }).click();
  await page.getByRole('textbox').fill('https://youtu.be/' + song.videoId);
  await page.getByRole('button', { name: 'Upload subtitles' }).click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls'),
  });
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.getByRole('button', { name: 'Home' }).press('Space');
  const open = page.getByRole('button', { name: /Open YouTube Video .*weather.csv/ });
  await expect(open).toBeVisible();
  await expect(page.getByText('weather.csv', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export Project JSON' }).press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'New attempt', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
});

test('Cancel and browser Back restore the selected result, filter, query, scroll and focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  let searches = 0;
  const songs = Array.from({ length: 8 }, (_, index) => ({
    ...song, videoId: 'abcdefghij' + index, title: 'Version ' + index,
  }));
  await page.route('**/api/music/search?*', route => {
    searches++;
    return route.fulfill({ json: songs });
  });
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: null }));
  const videos = page.getByRole('button', { name: 'Videos' });
  await videos.click();
  const input = page.getByRole('searchbox');
  await input.fill('Example');
  await input.press('Enter');
  await page.getByRole('button', { name: /Version 7/ }).click();
  const manual = page.getByRole('button', { name: 'Import subtitles for this video' });
  await manual.focus();
  await manual.scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.scrollY);
  expect(top).toBeGreaterThan(0);
  for (const method of ['cancel', 'back']) {
    await manual.press('Enter');
    await expect(page.getByRole('heading', { name: 'Import Subtitles for Learning' })).toBeInViewport();
    if (method === 'cancel') await page.getByRole('button', { name: 'Cancel' }).click();
    else await page.goBack();
    await expect(videos).toHaveAttribute('aria-pressed', 'true');
    await expect(input).toHaveValue('Example');
    await expect(manual).toBeFocused();
    await expect(manual).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(top);
  }
  expect(searches).toBe(1);
});

test('Back returns from nested imports and focus mode without leaving the site', async ({ page }) => {
  await page.getByRole('searchbox').fill('https://youtu.be/' + song.videoId);
  await page.getByRole('button', { name: 'Upload subtitles' }).click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls'),
  });
  const lesson = page.getByText('Synchronized Subtitles');
  await expect(lesson).toBeVisible();
  await page.getByRole('button', { name: 'Import Subtitles' }).click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.goBack();
  await expect(lesson).toBeVisible();
  await page.getByRole('button', { name: 'Focus Mode', exact: true }).click();
  await expect(page.getByRole('button', { name: /Exit Focus Mode/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: /Master Any Language/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Home' })).toBeEnabled();
  await page.goForward();
  await expect(lesson).toBeVisible();
});

test('returning to results after opening a lesson leaves the original song usable', async ({ page }) => {
  await page.route('**/api/music/search?*', route => route.fulfill({ json: [song] }));
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: track }));
  const input = page.getByRole('searchbox');
  await input.fill('Test Song');
  await input.press('Enter');
  const result = page.getByRole('button', { name: /^Test Song/ });
  await result.click();
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.goBack();
  await expect(result).toBeEnabled();
  await expect(page.getByText('Finding synced lyrics…')).toHaveCount(0);
  await expect(input).toHaveValue('Test Song');
});

test('Legal Notice keeps keyboard focus in the dialog and returns it to the opener', async ({ page }) => {
  await page.getByRole('searchbox').fill('https://youtu.be/' + song.videoId);
  await page.getByRole('button', { name: 'Upload subtitles' }).click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls'),
  });
  const lesson = page.getByText('Synchronized Subtitles');
  await expect(lesson).toBeVisible();
  const opener = page.getByRole('button', { name: 'Legal Notice', exact: true });
  const dismiss = page.getByRole('button', { name: 'I Understand' });
  const actions: string[] = [];
  page.on('filechooser', () => actions.push('restore'));
  page.on('download', () => actions.push('download'));

  await opener.press('Enter');
  await expect(dismiss).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Import Subtitles for Learning' })).toHaveCount(0);
  await expect(dismiss).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(lesson).toBeVisible();

  await opener.press('Enter');
  await expect(dismiss).toBeFocused();
  for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    await expect(dismiss).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(dismiss).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await dismiss.click();
  await expect(opener).toBeFocused();
  expect(actions).toEqual([]);
});
