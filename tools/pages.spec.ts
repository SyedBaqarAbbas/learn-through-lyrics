import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const app = 'https://learn-through-lyrics.vercel.app/';

test('try a line, replay it, learn from a mistake and finish the three guides', async ({ page }) => {
  await page.goto('docs/');
  await page.getByRole('button', { name: 'Try a line' }).click();
  await expect(page.getByRole('button', { name: 'Pause the line' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Replay the line' })).toBeVisible({ timeout: 8000 });
  const stopped = await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.currentTime);
  expect(stopped).toBeGreaterThan(3.55);
  expect(stopped).toBeLessThan(4.4);
  await page.keyboard.press('Enter');
  await expect(page.locator('audio')).toHaveJSProperty('paused', false);
  await page.keyboard.press('Escape');
  await expect(page.locator('audio')).toHaveJSProperty('paused', true);
  await expect(page.locator('#try')).toBeFocused();

  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'called' }).click();
  await expect(page.getByRole('status')).toContainText('Try again');
  await page.getByRole('button', { name: 'caught' }).click();
  await expect(page.locator('#blank')).toHaveText('caught');
  await expect(page.locator('#continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/docs\/start.html$/);
  await page.locator('.next .button').click();

  await page.getByRole('button', { name: '0.75× speed' }).click();
  await expect(page.locator('audio')).toHaveJSProperty('playbackRate', 0.75);
  await expect(page.locator('#caption .current')).toBeVisible();
  await page.getByText('Hide words').click();
  await expect(page.locator('#caption')).toBeHidden();
  await page.getByText('Show words').click();
  await expect(page.locator('#caption')).toBeVisible();
  await page.locator('.next .button').click();

  const word = page.getByRole('textbox');
  await word.fill('catch');
  await word.press('Enter');
  await expect(page.getByRole('status')).toContainText('Try');
  await word.fill(' Caught ');
  await word.press('Enter');
  await expect(page.getByRole('status')).toContainText('Right');
  await expect(page.locator('.next .button')).toHaveAttribute('href', app);
});

test('missing audio leaves a playable text exercise', async ({ page }) => {
  await page.route('**/train.mp3*', route => route.abort());
  await page.goto('docs/');
  await page.locator('#try').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'caught' }).click();
  await expect(page.locator('#continue')).toBeVisible();
});

test('phone navigation, TV screens and direct links to help', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('docs/');
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('navigation', { name: 'Main' }).getByText('Android TV').click();
  await page.getByLabel('Library').focus();
  for (const name of ['karaoke', 'quiz', 'review', 'library']) {
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('figure:visible img')).toHaveAttribute('src', 'tv/' + name + '.jpg');
  }
  await page.goto('docs/review.html#backup');
  await page.getByText('send the file to Android TV').click();
  await expect(page.locator('#transfer li').first()).toBeVisible();
  await page.goto('docs/start.html#subtitles');
  const download = page.waitForEvent('download');
  await page.getByText('Download CSV template').click();
  expect((await readFile(await (await download).path(), 'utf8')).trim()).toBe(await page.locator('pre').innerText());
});

test('old bookmarks and the original storage origin still work', async ({ page }) => {
  await page.goto('./?from=bookmark#faq');
  await expect(page).toHaveURL(/\/docs\/\?from=bookmark#faq$/);
  await page.getByText('Where are my saved lessons?').click();
  await page.getByText('Move a lesson or recover an older save').click();
  await page.getByText('Open your old library').click();
  await expect(page).toHaveURL(/\/app\/backup.html$/);
  await expect(page.getByText('Restore Backup', { exact: true })).toBeVisible();
  await page.route(app + '**', route => route.fulfill({ body: 'App' }));
  await page.goto('app/#starter');
  await expect(page).toHaveURL(app + '#starter');
});

test('the guides and TV walkthrough remain usable without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  await page.goto('docs/');
  await page.getByRole('link', { name: 'Explore guides' }).click();
  await expect(page).toHaveURL(/#guides$/);
  await page.getByRole('navigation', { name: 'Main' }).getByText('Android TV').click();
  await page.getByLabel('Quiz').check();
  await expect(page.locator('figure:visible img')).toHaveAttribute('src', 'tv/quiz.jpg');
  await page.close();
});

test('all published pages load their assets and fit small and large screens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  for (const name of ['index', 'start', 'listen', 'review', 'tv']) {
    await page.goto('docs/' + name + '.html');
    await expect(page.locator('h1:visible')).toHaveCount(1);
    expect(await page.content()).not.toContain('{{');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => {
        image.loading = 'eager';
        return image.decode();
      }));
      document.querySelectorAll('details').forEach(details => { details.open = true; });
    });
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(width);
    }
  }
  expect(errors).toEqual([]);
});
