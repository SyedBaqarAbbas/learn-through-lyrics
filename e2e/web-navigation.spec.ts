import { expect, test } from '@playwright/test';
import { song } from './musicFixture';

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', route => route.abort());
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
  await page.getByRole('button', { name: 'Start Learning' }).click();
  await expect(page.getByText('https://www.youtube.com/watch?v=' + song.videoId)).toBeVisible();
  await expect(page.getByLabel('Choose a CSV, SRT or VTT subtitle file')).toHaveAttribute('accept', '.csv,.srt,.vtt');
  expect(queries).toEqual(['Abracadabra']);
});

test('keyboard users can return Home and open saved lessons independently of export and delete', async ({ page }) => {
  await page.getByRole('button', { name: 'Paste link' }).click();
  await page.getByRole('textbox').fill('https://youtu.be/' + song.videoId);
  await page.getByRole('button', { name: 'Start Learning' }).click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls'),
  });
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.getByRole('button', { name: 'Home' }).press('Space');
  const open = page.getByRole('button', { name: /Open YouTube Video .*weather.csv/ });
  await expect(open).toBeVisible();
  await expect(page.getByText('weather.csv', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export Project JSON' }).press('Shift+Tab');
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
});
