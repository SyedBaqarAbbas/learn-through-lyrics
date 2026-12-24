import { test, expect } from '@playwright/test';
import { briefings, song, track } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

const alternates = Array.from({ length: 8 }, (_, i) => ({
  ...song, videoId: 'abcdefghij' + i, artist: 'Singer ' + i, byline: 'Singer ' + i,
  title: song.title + (i % 2 ? ' (Cover)' : ' (Instrumental)'),
}));

test.beforeEach(async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.route('https://img.youtube.com/**', route => route.abort());
  await page.goto('/');
});

test('later songs surface on mobile while alternatives and confirmed lookup results remain available', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const lookups: string[] = [];
  await page.route('**/api/music/search?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('more')).toBe('1');
    return route.fulfill({ json: [...alternates, { ...song, artist: null }, song] });
  });
  await page.route('**/api/music/lyrics?*', route => {
    const artist = new URL(route.request().url()).searchParams.get('artist')!;
    lookups.push(artist);
    return route.fulfill({ json: artist === song.artist ? track : null });
  });
  const search = page.getByRole('searchbox');
  await search.fill(song.title);
  await search.press('Enter');
  const results = page.getByRole('listitem');
  await expect(results.first()).toContainText(song.byline);
  await expect(results).toHaveCount(8);
  expect(lookups).toEqual([]);
  await page.getByRole('button', { name: 'Show 1 more recording' }).press('Enter');
  await expect(results).toHaveCount(9);
  await expect(results.last()).toContainText('Instrumental');
  await expect(results.last().getByRole('button')).toBeFocused();
  await results.last().getByRole('button').press('Enter');
  await expect(page.getByRole('alert')).toContainText('No synced lyrics');
  await expect(search).toHaveValue(song.title);
  await results.first().getByRole('button').click();
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.goBack();
  await expect(results.first()).toContainText('Synced lyrics found');
  await expect(results.last()).toContainText('No synced match');
  expect(lookups).toEqual(['Singer 6', song.artist]);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});

test('refining a search preserves the title, highlights the requested credit and keeps Videos in provider order', async ({ page }) => {
  await page.route('**/api/music/search?*', route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') === 'videos') {
      expect(params.get('q')).toBe(song.title + ' Example');
      return route.fulfill({ json: [alternates[0], song] });
    }
    const other = { ...alternates[1], title: song.title };
    return route.fulfill({ json: params.get('q') === song.title ? [other] : [other, song] });
  });
  const search = page.getByRole('searchbox');
  await search.fill(song.title);
  await search.press('Enter');
  await page.getByRole('button', { name: 'Edit title or artist' }).click();
  await expect(search).toBeFocused();
  await page.keyboard.type(' Example');
  await search.press('Enter');
  const first = page.getByRole('listitem').first();
  await expect(first).toContainText(song.byline);
  await expect(first).toContainText('Artist match');
  await page.getByRole('button', { name: 'Videos' }).click();
  await expect(first).toContainText(alternates[0].byline);
  await expect(search).toHaveValue(song.title + ' Example');
});

test('an empty song search can switch to Videos and a service error never claims lyrics are missing', async ({ page }) => {
  const query = song.title + ' Missing Artist';
  await page.route('**/api/music/search?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('q')).toBe(query);
    return route.fulfill({ json: params.get('kind') === 'videos' ? [song] : [] });
  });
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ status: 502 }));
  const search = page.getByRole('searchbox');
  await search.fill(query);
  await search.press('Enter');
  await expect(page.getByRole('status')).toContainText('switch to Videos');
  await page.getByRole('button', { name: 'Videos' }).click();
  await page.getByRole('button', { name: /Test Song/ }).click();
  await expect(page.getByRole('alert')).toContainText('retry');
  await expect(page.getByRole('listitem')).not.toContainText('No synced match');
  await expect(search).toHaveValue(query);
});

test('keyboard checks stay attached to each recording after Back', async ({ page }) => {
  await page.route('**/api/music/search?*', route => route.fulfill({ json: briefings }));
  let calls = 0;
  await page.route('**/api/music/lyrics?*', route => {
    calls++;
    if (calls === 2) return route.fulfill({ status: 502 });
    return route.fulfill({ json: calls === 1 ? null : track });
  });
  const input = page.getByRole('searchbox');
  await input.fill(briefings[0].title);
  await input.press('Enter');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(3);
  const first = page.getByRole('button', { name: /Recording 0001/ });
  const second = page.getByRole('button', { name: /Recording 0002/ });
  await page.getByRole('button', { name: 'Edit title or artist' }).press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first).toContainText('No synced match · Retry');
  await expect(first).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /Import subtitles/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(second).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(second).toContainText('Lookup failed · Retry');
  await expect(second).toBeFocused();
  await page.getByRole('button', { name: /Evening edition/ }).press('Enter');
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.goBack();
  await expect(rows.first()).toContainText('No synced match');
  await expect(second).toContainText('Lookup failed');
  await expect(rows.last()).toContainText('Synced lyrics found');
  expect(calls).toBe(3);
});

test('a saved briefing opens offline after empty and failed fresh checks', async ({ page }) => {
  await page.route('**/api/music/search?*', route => route.fulfill({ json: briefings }));
  let calls = 0;
  await page.route('**/api/music/lyrics?*', route => {
    calls++;
    if (calls === 1) return route.fulfill({ json: track });
    if (calls === 2) return route.fulfill({ json: null });
    return route.fulfill({ status: 502 });
  });
  const search = page.getByRole('searchbox');
  await search.fill(briefings[0].title);
  await search.press('Enter');
  const result = page.getByRole('button', { name: /Recording 0001/ });
  await result.click();
  await page.getByRole('button', { name: 'typing' }).click();
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(result).toContainText('Resume saved lesson');
  await expect(page.getByRole('button', { name: /Recording 0002/ })).not.toContainText('In library');
  const fresh = page.getByRole('button', { name: 'Check fresh lyrics' });
  await fresh.click();
  await expect(page.getByRole('alert')).toContainText('No synced lyrics');
  await fresh.click();
  await expect(page.getByRole('alert')).toContainText('Couldn’t reach');
  await result.click();
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
  expect(calls).toBe(3);
});
