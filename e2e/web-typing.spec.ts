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

async function typeAnswer(page: Page, answer: string) {
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await input.fill(answer);
  await input.press('Enter');
}

async function chooseExpert(page: Page) {
  await page.getByRole('combobox').selectOption('expert');
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: /confirm & restart/i }).click();
}

test('Typing waits for every blank and reviews the word the learner actually missed', async ({ page }) => {
  await openTyping(page, '0,6,rain falls\n6,6,sun');
  await chooseExpert(page);
  await page.evaluate(() => { window.tvPlayer.time = 7; });
  const playback = () => page.evaluate(() => window.tvPlayer.getPlayerState());
  await expect.poll(playback).toBe(2);
  await typeAnswer(page, 'rain');
  await expect(page.getByText('Blank 2 of 2')).toBeVisible();
  await typeAnswer(page, 'rains');
  await expect(page.getByText('Try again.')).toBeVisible();
  await expect(page.getByText('50% (1/2)')).toBeVisible();
  expect(await playback()).toBe(2);

  await typeAnswer(page, 'falls');
  await expect(page.getByRole('paragraph').filter({ hasText: /^rain falls$/ })).toBeVisible();
  await expect.poll(playback).toBe(1);
  await page.evaluate(() => { window.tvPlayer.time = 6.25; });
  await expect(page.getByRole('textbox', { name: /type missing word/i })).toBeEnabled();
  await typeAnswer(page, 'sun');
  await expect(page.getByText('rains', { exact: true })).toBeVisible();
  await expect(page.getByText('falls', { exact: true })).toBeVisible();
  await expect(page.getByText(/75%/)).toBeVisible();
  await page.getByRole('button', { name: /play again/i }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(page.getByText('Blank 1 of 2')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /type missing word/i })).toHaveValue('');
});

test('switching between Typing and Multiple Choice preserves each unfinished blank', async ({ page }) => {
  await openTyping(page, '0,6,rain falls outside');
  await chooseExpert(page);
  await typeAnswer(page, 'rain');
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expect(page.getByText('Blank 2 of 3')).toBeVisible();
  const wrong = page.getByRole('button', { name: /^[1-4] (?!falls$)/ }).first();
  await wrong.click();
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByText('Blank 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expect(wrong).toBeDisabled();
  await page.getByRole('button', { name: /^[1-4] falls$/ }).click();
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByText('Blank 3 of 3')).toBeVisible();
  await expect(page.getByText('67% (2/3)')).toBeVisible();
  await typeAnswer(page, 'outside');
  await expect(page.getByRole('button', { name: /play again/i })).toBeVisible();
});
