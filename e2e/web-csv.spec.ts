import { expect, test } from '@playwright/test';
import { song } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

function csv(name: string, rows: string) {
  return { name, mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n' + rows) };
}

test.beforeEach(async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://**', route => route.abort());
  await page.goto('/');
});

test('correcting a CSV keeps the selected recording, language and original lesson', async ({ page }) => {
  const file = page.getByLabel('Choose a CSV, SRT or VTT subtitle file');
  const url = 'https://www.youtube.com/watch?v=' + song.videoId;
  await page.getByRole('searchbox').fill(url);
  await page.getByRole('button', { name: 'Upload subtitles' }).click();
  await expect(file).toBeVisible();
  await page.evaluate(() => { window.tvPlayer.duration = 0; });
  await file.setInputFiles(csv('original.csv', '1,3,Original line'));
  await expect(page.getByText('Original line')).toBeVisible();
  await page.getByRole('button', { name: 'Import Subtitles' }).click();
  const language = page.getByLabel('Target language');
  await language.selectOption('es');
  await page.getByLabel('Lesson name (optional)').fill('Puerto');
  await page.evaluate(() => { window.tvPlayer.duration = 19; });
  await file.setInputFiles(csv('new.csv', '0,3,Hola\ninvalid,-3,No\n300,3,Fin'));
  const alert = page.getByRole('alert');
  await expect(alert).toContainText(/row 3.*Start.*Duration/);
  await expect(alert).toContainText(/row 4.*19 seconds/);
  await expect(file).toHaveValue('');
  await expect(language).toHaveValue('es');
  await expect(page.getByText(url)).toBeVisible();

  await file.setInputFiles(csv('new.csv', '0,3,Hola\n3,3,No\n18.75,.25,Fin'));
  await expect(alert).toHaveCount(0);
  await page.getByText('Fin', { exact: true }).click();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(18.75);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Open .*\.csv/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Open Puerto, new.csv/ })).toBeVisible();
  await expect(page.getByText('Spanish', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Attempt /)).toHaveCount(0);
  await page.getByRole('button', { name: /Open original\.csv/ }).click();
  await expect(page.getByText('Original line')).toBeVisible();
});

test('checks the search result runtime while the preview duration is unknown', async ({ page }) => {
  await page.route('**/api/music/search?*', route => route.fulfill({ json: [{ ...song, duration: 19 }] }));
  await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: null }));
  const search = page.getByRole('searchbox');
  await search.fill(song.title);
  await search.press('Enter');
  await page.getByRole('button', { name: /Test Song/ }).click();
  await page.getByRole('button', { name: 'Import subtitles for this video' }).click();
  const file = page.getByLabel('Choose a CSV, SRT or VTT subtitle file');
  await expect(file).toBeVisible();
  await page.evaluate(() => { window.tvPlayer.duration = 0; });
  await file.setInputFiles(csv('lyrics.csv', '18,2,Last line'));
  await expect(page.getByRole('alert')).toContainText(/row 2.*19 seconds/);
});
