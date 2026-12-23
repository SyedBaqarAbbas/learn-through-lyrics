import { expect, test } from '@playwright/test';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });

test('retry creates a new player after an embedding error', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.evaluate(() => window.tvPlayer.fail(150));
  await expect(page.getByText(/disabled embedding/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Text only' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText(/disabled embedding/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(1);
});

test('retry refetches the API after both a timeout and a connection error', async ({ page }) => {
  await page.clock.install();
  let requests = 0;
  await page.route('https://www.youtube.com/iframe_api', route => {
    requests++;
    if (requests === 1) {
      // A script that loads without calling the readiness hook leaves the API pending.
      return route.fulfill({ contentType: 'application/javascript', body: '/* no callback */' });
    }
    return route.abort();
  });
  await openTvLesson(page);
  await expect.poll(() => requests).toBe(1);
  await page.clock.fastForward(16000);
  await expect(page.getByRole('alert')).toContainText('too long');
  const retry = page.getByRole('button', { name: 'Retry' });
  await retry.click();
  await expect(page.getByRole('alert')).toContainText('Could not connect to YouTube.');
  await retry.click();
  await expect.poll(() => requests).toBe(3);
  await expect(retry).toBeEnabled();
});
