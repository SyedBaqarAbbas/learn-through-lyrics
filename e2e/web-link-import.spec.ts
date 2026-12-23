import { expect, test } from '@playwright/test';
import { song, track } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

for (const width of [360, 1280]) {
  test(`manual links explain the upload and survive a switch to music search at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await mockTvPlayer(page);
    await page.route('https://*.ytimg.com/**', route => route.abort());
    await page.route('https://img.youtube.com/**', route => route.abort());
    await page.route('**/api/music/search?*', route => route.fulfill({ json: [song] }));
    await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: track }));
    await page.goto('/');

    const paste = page.getByRole('button', { name: 'Paste link' });
    const input = page.getByRole('textbox', { name: /YouTube video URL/ });
    const submit = page.getByRole('button', { name: 'Upload subtitles' });
    const searchInstead = page.getByRole('button', { name: 'Search by title instead' });
    const search = page.getByRole('searchbox');
    const link = 'https://youtu.be/' + song.videoId + '?t=19';
    await paste.click();
    await expect(page.getByText(/CSV, SRT or VTT subtitle file/)).toBeInViewport();
    await expect(searchInstead).toBeInViewport();
    await input.fill('https://youtu.be/bad');
    await submit.click();
    await expect(page.getByText(/Invalid YouTube URL/)).toBeVisible();
    await expect(searchInstead).toBeVisible();
    await input.fill(link);
    await expect(page.getByText(/Invalid YouTube URL/)).toBeHidden();
    await expect(submit).toBeInViewport();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await submit.click();

    const upload = page.getByLabel('Choose a CSV, SRT or VTT subtitle file');
    await expect(upload).toHaveAttribute('accept', '.csv,.srt,.vtt');
    await expect(page.getByText('https://www.youtube.com/watch?v=' + song.videoId)).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(input).toHaveValue(link);
    await searchInstead.click();
    await expect(search).toBeFocused();
    await search.fill(song.title);
    await search.press('Enter');
    await page.getByRole('button', { name: /Test Song/ }).click();
    await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
    await page.goBack();
    await paste.click();
    await expect(input).toHaveValue(link);
    await submit.click();
    await page.goBack();
    await expect(input).toHaveValue(link);
    await page.getByRole('button', { name: 'Search music' }).click();
    await paste.click();
    await expect(input).toHaveValue(link);

    await submit.click();
    await upload.setInputFiles({
      name: 'weather.vtt', mimeType: 'text/vtt',
      buffer: Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:06.000\nClouds gather'),
    });
    await expect(page.getByText('Clouds gather').first()).toBeVisible();
  });
}
