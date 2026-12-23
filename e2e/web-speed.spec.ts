import { expect, test } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

test('laptop playback controls stay visible across modes, focus and resume', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockTvPlayer(page);
  await page.goto('/');
  const button = (name: RegExp) => page.getByRole('button', { name });
  await button(/^paste link$/i).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await button(/^upload subtitles$/i).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'weather.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls softly\n6,6,clouds gather slowly'),
  });
  await page.waitForFunction(() => !!window.tvPlayer);

  const group = page.getByRole('group', { name: 'Playback speed' });
  const rate = (n: number) => group.getByRole('button', { name: n + 'x', exact: true });
  async function checkSpeed(n: number) {
    await expect(group).toHaveCount(1);
    await expect(group.getByRole('button', { pressed: true })).toHaveText(n + 'x');
    await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlaybackRate())).toBe(n);
    await expect(group).toBeInViewport({ ratio: 0.95 });
    await expect(button(/replay/i).first()).toBeInViewport({ ratio: 0.95 });
  }

  // Check visibility before any speed click can scroll the page.
  await checkSpeed(1);
  await expect(page.locator('p').filter({ hasText: 'rain falls softly' }).first()).toBeInViewport();
  await rate(1.5).click();
  await button(/^karaoke$/i).click();
  await checkSpeed(1.5);
  await expect(page.locator('h2').filter({ hasText: 'rain falls softly' })).toBeInViewport();
  await rate(0.5).click();
  await button(/^multiple choice$/i).click();
  await button(/^play first line$/i).click();
  await checkSpeed(0.5);
  await button(/^focus mode$/i).click();
  await checkSpeed(0.5);
  await button(/exit focus mode/i).click();
  await rate(1.5).click();
  await button(/^typing$/i).click();
  await checkSpeed(1.5);
  await button(/^home$/i).click();
  await page.reload();
  await button(/^Open /i).first().click();
  await button(/^play first line$/i).click();
  await checkSpeed(1.5);
});
