import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

// Signed, zero-filled PCM exercises the browser's decoder and clock without a recording.
function silentWav(seconds: number) {
  const rate = 8000;
  const bytes = seconds * rate * 2;
  const buffer = Buffer.alloc(44 + bytes);
  buffer.write('RIFF');
  buffer.writeUInt32LE(36 + bytes, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(bytes, 40);
  return { name: 'private.wav', mimeType: 'audio/wav', buffer };
}

const recording = silentWav(18);
const damaged = { ...recording, buffer: Buffer.from('not a WAV') };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const embed = (page: Page) => page.locator('[id^="yt-player-"]');

test.beforeEach(async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://**/*', route => route.abort());
});

async function openWebLesson(page: Page) {
  await page.goto('/');
  await button(page, 'Paste link').click();
  await page.getByRole('textbox').fill('https://youtu.be/abcdefghijk');
  await button(page, 'Upload subtitles').click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Start,Duration,Text\n0,6,rain\n6,6,clouds'),
  });
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
}

async function openPicker(page: Page, name = 'Audio only') {
  await expect(button(page, name)).toBeEnabled();
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    button(page, name).press('Enter'),
  ]);
  expect(await picker.element().getAttribute('accept')).toBe('audio/*');
  return picker;
}

async function expectAudioOnly(page: Page) {
  const audio = page.locator('audio');
  await expect(audio).toHaveJSProperty('duration', 18);
  await expect(embed(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.tvPlayer.calls)).toContain('destroy');
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).not.toBe(1);
  await expect(button(page, 'Video')).toBeEnabled();
  return audio;
}

test('web keyboard switches sources mid-quiz without losing the current question', async ({ page }) => {
  await openWebLesson(page);
  await button(page, '0.75x').click();
  await page.getByRole('button', { name: /^multiple choice$/i }).click();
  await button(page, 'Play first line').click();
  const rain = page.getByRole('button', { name: /^[1-4] rain$/ });
  await rain.click();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await page.evaluate(() => { window.tvPlayer.time = 9; });
  await expect(page.getByText('Question 2 of 2')).toBeVisible();
  await page.evaluate(() => window.tvPlayer.pauseVideo());
  await rain.click(); // Incorrect for the second question.
  await expect(rain).toBeDisabled();

  const picker = await openPicker(page);
  await picker.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('playbackRate', 0.75);
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('currentTime', 9);
  await expect(rain).toBeDisabled();

  await page.keyboard.press('r');
  await expect(audio).toHaveJSProperty('paused', false);
  const replayAt = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(replayAt).toBeGreaterThanOrEqual(5.75);
  expect(replayAt).toBeLessThan(8);
  // Overrun the clip. The exercise must stop on its unanswered line.
  await audio.evaluate((el: HTMLAudioElement) => { el.currentTime = 13; });
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('currentTime', 11.95);
  await button(page, 'Video').press('Enter');
  await expect(page.locator('audio')).toHaveCount(0);
  await expect(embed(page)).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBeCloseTo(11.95);
  expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(0.75);
  await expect(rain).toBeDisabled();
  await page.getByRole('button', { name: /^[1-4] clouds$/ }).click();
  await expect(page.getByText(/You completed all/)).toBeVisible();
});

test('web keeps a working source through cancellation and unreadable files, and releases it on Home', async ({ page }) => {
  await openWebLesson(page);
  await page.getByTitle('Play (Space)', { exact: true }).click();
  await expect(button(page, 'Audio only')).toHaveAccessibleDescription(/matching/);
  const cancel = await openPicker(page);
  await cancel.element().dispatchEvent('cancel');
  await expect(embed(page)).toBeAttached();
  const invalid = await openPicker(page);
  await invalid.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(1);

  const retry = await openPicker(page);
  await retry.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('paused', false);
  const original = await page.evaluateHandle(() => document.querySelector('audio')!);
  const replacement = await openPicker(page, 'Change audio');
  await replacement.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  expect(await original.evaluate(el => el.isConnected && !el.paused)).toBe(true);

  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download Project').click(),
  ]);
  const json = await readFile(await backup.path(), 'utf8');
  expect(JSON.parse(json).project.youtubeVideoId).toBe('abcdefghijk');
  expect(json).not.toMatch(/private\.wav|blob:|data:audio/);
  expect(json).not.toContain(recording.buffer.subarray(0, 24).toString('base64'));
  await button(page, 'Home').click();
  await expect.poll(() => original.evaluate(el => el.paused && !el.hasAttribute('src'))).toBe(true);
  await page.getByRole('button', { name: /Open weather.csv/ }).click();
  await expect(embed(page)).toBeAttached();
  await expect(button(page, 'Change audio')).toHaveCount(0);
});

test('TV remote switches sources and controls playback in Watch', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await openTvLesson(page);
  await expect(button(page, 'Play')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Pause')).toBeFocused();
  await page.evaluate(() => { window.tvPlayer.time = 3; });
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Audio only')).toBeFocused();
  await expect(button(page, 'Audio only')).toHaveAccessibleDescription(/matching/);
  // Android pauses the activity while the file chooser is in front.
  const cancelled = await openPicker(page);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await cancelled.element().dispatchEvent('cancel');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(button(page, 'Audio only')).toBeFocused();
  const picker = await openPicker(page);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await picker.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(button(page, 'Video')).toBeFocused();
  await expect(audio).toHaveJSProperty('paused', false);
  expect(await audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => window.tvMedia?.('next'));
  await expect(page.locator('.lyrics h2')).toHaveText('clouds');
  await page.evaluate(() => window.tvMedia?.('pause'));
  await expect(audio).toHaveJSProperty('paused', true);
  const position = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(position).toBeGreaterThanOrEqual(6);
  await page.keyboard.press('Enter');
  await expect(embed(page)).toBeAttached();
  await expect(audio).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBeCloseTo(position, 1);
  await expect(button(page, 'Play')).toBeVisible();
});

test('TV quiz retains speed, position and rejected answers after a failed selection and retry', async ({ page }) => {
  await openTvLesson(page);
  await button(page, 'Slower').click();
  await button(page, 'Quiz').click();
  await button(page, 'rain').click();
  await page.evaluate(() => { window.tvPlayer.time = 9; });
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await button(page, 'rain').click();
  await expect(button(page, 'rain')).toBeDisabled();
  await page.evaluate(() => window.tvMedia?.('pause'));

  const invalid = await openPicker(page);
  await invalid.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  await expect(embed(page)).toBeAttached();
  const retry = await openPicker(page);
  await retry.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('playbackRate', 0.75);
  await expect(audio).toHaveJSProperty('currentTime', 9);
  await expect(button(page, 'rain')).toBeDisabled();
  await expect(button(page, 'clouds')).toBeEnabled();
  await button(page, 'Replay').press('Enter');
  await expect(audio).toHaveJSProperty('paused', false);
  const replayAt = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(replayAt).toBeGreaterThanOrEqual(5.75);
  expect(replayAt).toBeLessThan(8);
  await button(page, 'Video').press('Enter');
  await expect(embed(page)).toBeAttached();
  await expect(button(page, 'Pause')).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(0.75);
  await expect(button(page, 'rain')).toBeDisabled();
  await expect(button(page, 'clouds')).toBeEnabled();
});
