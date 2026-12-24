import { expect, test } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

test('word lookup is optional, leaves playback paused and stays out of recall', async ({ page }) => {
  const outgoing: string[] = [];
  await page.route('**/*.wiktionary.org/**', route => {
    outgoing.push(route.request().url());
    return route.abort();
  });
  await mockTvPlayer(page);
  await page.goto('/');
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await page.getByRole('button', { name: /upload subtitles/i }).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'test.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,Toujours montaña'),
  });
  const meaning = (word: string) => page.getByRole('button', { name: 'Meaning of ' + word }).first();
  const known = meaning('Toujours');
  await expect(known).toBeVisible();
  await expect(page.getByText(/click an underlined word.*tab.*enter/i)).toBeVisible();
  await page.waitForFunction(() => !!window.tvPlayer);
  const position = () => page.evaluate(() => [window.tvPlayer.time, window.tvPlayer.getPlayerState()]);
  const before = await position();
  await known.press('Enter');
  await expect(page.getByText(/always, still/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(known).toBeFocused();

  const unknown = meaning('montaña');
  await unknown.press('Enter');
  await expect(page.getByText(/meaning unavailable/i)).toBeVisible();
  const link = page.getByRole('link', { name: /Wiktionary/ });
  await expect(link).toHaveAttribute('href', 'https://en.wiktionary.org/wiki/monta%C3%B1a');
  await expect(link).toHaveAttribute('rel', /noreferrer/);
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await page.keyboard.press('Space');
  expect(await position()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(unknown).toBeFocused();
  expect(await position()).toEqual(before);
  expect(outgoing).toEqual([]);
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expect(page.getByRole('button', { name: /^Meaning of/ })).toHaveCount(0);
});

test('paused lookup selects one word in an unknown-language caption', async ({ page }) => {
  await mockTvPlayer(page);
  await page.goto('/');
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await page.getByRole('button', { name: /upload subtitles/i }).click();
  await page.locator('#subtitle-language').selectOption('');
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'days.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n0,6,今天阳光很好！'),
  });
  const today = page.getByRole('button', { name: 'Meaning of 今天', exact: true }).first();
  await expect(today).toBeVisible();
  await expect(page.getByRole('button', { name: 'Meaning of 阳光', exact: true }).first()).toBeVisible();
  await today.press('Enter');
  await expect(page.getByRole('link', { name: /Wiktionary/ })).toHaveAttribute('href',
    'https://en.wiktionary.org/wiki/' + encodeURIComponent('今天'));
  await page.keyboard.press('Escape');
  await expect(today).toBeFocused();
});
