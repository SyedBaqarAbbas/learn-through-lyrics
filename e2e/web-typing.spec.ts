import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

async function openTyping(page: Page, csv: string) {
  await mockTvPlayer(page);
  await page.goto('/');
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await page.getByRole('button', { name: /start learning/i }).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n' + csv),
  });
  await page.getByRole('button', { name: /^typing$/i }).click();
}

test('the typing field and Submit fit side by side on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTyping(page, '0,6,rain falls');
  const input = page.getByRole('textbox', { name: /type missing word/i });
  const submit = page.getByRole('button', { name: 'Submit' });
  await input.fill('rain');
  await expect(submit).toBeEnabled();
  await expect(input).toBeInViewport({ ratio: 1 });
  await expect(submit).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
